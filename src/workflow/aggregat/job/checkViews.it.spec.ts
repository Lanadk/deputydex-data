import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Pool } from 'pg';
import { Logger, LogLevel } from '../../../utils/logger';
import { createTestPool, uniqueTestName } from '../../_common/infrastructure/db/test-helpers/testDbPool';
import { PipelineJob } from '../../_common/job/PipelineJob';
import { ViewEntry } from '../registry';
import { checkViews, fixCommands, ViewStatus } from './checkViews';
import { recreateViews } from './recreateView';

// deputydex-data#91 : une vue dont le .sql change après sa création doit être
// signalée en retard, puis remise à jour par recreateView (avec les vues qui en
// dépendent, emportées par le CASCADE).
describe('checkViews / recreateViews (integration)', () => {
    const silent = new Logger(LogLevel.ERROR);
    const table = uniqueTestName('it_cv_source');
    const source = uniqueTestName('it_cv_source_view'); // vue lue par `dependent`
    const dependent = uniqueTestName('it_cv_dependent');
    const neverCreated = uniqueTestName('it_cv_missing');

    let pool: Pool;
    let workDir: string;
    let registry: Record<string, ViewEntry>;

    const sqlPath = (viewName: string) => path.join(workDir, `${viewName}.sql`);
    const writeSourceSql = (columns: string) =>
        fs.writeFileSync(sqlPath(source), `CREATE MATERIALIZED VIEW IF NOT EXISTS ${source} AS SELECT ${columns} FROM ${table};\r\n`);

    const statuses = async (): Promise<Record<string, ViewStatus>> =>
        Object.fromEntries((await checkViews(pool, registry)).map(check => [check.viewName, check.status]));

    const createAll = () =>
        new PipelineJob(pool, silent).run([source, dependent].map(viewName => ({
            kind: 'createView' as const,
            label: viewName,
            viewName,
            path: sqlPath(viewName),
        })));

    beforeAll(async () => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        pool = createTestPool();
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkviews-it-'));

        await pool.query(`CREATE TABLE ${table} (id INT PRIMARY KEY, label TEXT)`);
        await pool.query(`INSERT INTO ${table} VALUES (1, 'a'), (2, 'b')`);

        writeSourceSql('id');
        fs.writeFileSync(sqlPath(dependent), `CREATE MATERIALIZED VIEW IF NOT EXISTS ${dependent} AS SELECT count(*)::int AS n FROM ${source};`);
        fs.writeFileSync(sqlPath(neverCreated), `CREATE MATERIALIZED VIEW IF NOT EXISTS ${neverCreated} AS SELECT 1 AS x;`);

        // Ordre du registre = ordre de création : la source avant la vue qui la lit.
        registry = {
            [source]: { domain: 'test', sqlPath: sqlPath(source) },
            [dependent]: { domain: 'test', sqlPath: sqlPath(dependent) },
            [neverCreated]: { domain: 'test', sqlPath: sqlPath(neverCreated) },
        };
    });

    afterAll(async () => {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${source} CASCADE`);
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${neverCreated}`);
        await pool.query(`DROP TABLE IF EXISTS ${table}`);
        await pool.end();
        fs.rmSync(workDir, { recursive: true, force: true });
        jest.restoreAllMocks();
    });

    it('le one-shot enregistre l\'empreinte des vues qu\'il crée : elles sont à jour', async () => {
        await createAll();

        expect(await statuses()).toEqual({ [source]: 'up_to_date', [dependent]: 'up_to_date', [neverCreated]: 'missing' });
    });

    it('un .sql modifié après la création : la vue est en retard, le one-shot ne la corrige pas', async () => {
        writeSourceSql('id, label');
        await createAll(); // IF NOT EXISTS : ignore la vue existante, garde son ancienne empreinte

        const checks = await checkViews(pool, registry);
        expect(Object.fromEntries(checks.map(c => [c.viewName, c.status]))).toEqual({
            [source]: 'stale', [dependent]: 'up_to_date', [neverCreated]: 'missing',
        });
        expect(fixCommands(checks)[0]).toBe(`npx ts-node src/workflow/aggregat/job/recreateView.ts ${source} --yes`);
    });

    it('recreateViews applique le nouveau .sql et recrée la vue dépendante emportée par le CASCADE', async () => {
        const recreated = await recreateViews(pool, registry, [source], silent);

        expect(recreated).toEqual([source, dependent]); // pas neverCreated : absente avant, hors périmètre
        expect(await statuses()).toEqual({ [source]: 'up_to_date', [dependent]: 'up_to_date', [neverCreated]: 'missing' });
        const { rows } = await pool.query(`SELECT id, label FROM ${source} ORDER BY id`);
        expect(rows).toEqual([{ id: 1, label: 'a' }, { id: 2, label: 'b' }]);
        expect((await pool.query(`SELECT n FROM ${dependent}`)).rows).toEqual([{ n: 2 }]);
    });

    it('une vue sans empreinte (créée avant le mécanisme) est signalée « inconnue »', async () => {
        await pool.query(`COMMENT ON MATERIALIZED VIEW ${dependent} IS NULL`);

        expect((await statuses())[dependent]).toBe('unknown');

        await recreateViews(pool, registry, [dependent], silent);
        expect((await statuses())[dependent]).toBe('up_to_date');
    });

    it('un .sql en erreur annule toute la recréation : les vues existantes restent en place', async () => {
        fs.writeFileSync(sqlPath(source), `CREATE MATERIALIZED VIEW IF NOT EXISTS ${source} AS SELECT colonne_inexistante FROM ${table};`);

        await expect(recreateViews(pool, registry, [source], silent)).rejects.toThrow(/colonne_inexistante/);

        const { rows } = await pool.query(`SELECT id, label FROM ${source} ORDER BY id`);
        expect(rows).toHaveLength(2);
        expect((await pool.query(`SELECT n FROM ${dependent}`)).rows).toEqual([{ n: 2 }]);
    });
});
