import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Pool } from 'pg';
import { Logger, LogLevel } from '../../../utils/logger';
import { createTestPool, uniqueTestName } from '../../_common/infrastructure/db/test-helpers/testDbPool';
import { PipelineJob } from '../../_common/job/PipelineJob';
import { ViewEntry } from '../registry';
import { checkViews, findRemovedViews } from './checkViews';
import { planSync, syncViews } from './syncViews';

// syncViews aligne la base sur le registre en une passe : vue retirée du
// registre supprimée, vue absente créée, vue en retard recréée (avec la vue qui
// la lit, emportée par le CASCADE), vue à jour laissée en place.
describe('syncViews (integration)', () => {
    const silent = new Logger(LogLevel.ERROR);
    // Préfixe propre au test : findRemovedViews ne voit que ses vues, jamais
    // celles d'un autre test ou de la base de dev.
    const prefix = `${uniqueTestName('it_sv')}_`;
    const table = `${prefix}t`;
    const upToDate = `${prefix}up`;
    const stale = `${prefix}stale`;
    const dependent = `${prefix}dep`; // lit `stale`
    const missing = `${prefix}missing`;
    const removed = `${prefix}removed`;
    const removedRead = `${prefix}removed_read`; // retirée, mais lue par `reader`
    const reader = `${prefix}reader`;

    let pool: Pool;
    let workDir: string;
    let registry: Record<string, ViewEntry>;

    const sqlPath = (viewName: string) => path.join(workDir, `${viewName}.sql`);
    const writeSql = (viewName: string, select: string) =>
        fs.writeFileSync(sqlPath(viewName), `CREATE MATERIALIZED VIEW IF NOT EXISTS ${viewName} AS ${select};\n`);
    const create = (viewNames: string[]) =>
        new PipelineJob(pool, silent).run(viewNames.map(viewName => ({
            kind: 'createView' as const, label: viewName, viewName, path: sqlPath(viewName),
        })));
    const exists = async (viewName: string) =>
        (await pool.query(`SELECT to_regclass($1) IS NOT NULL AS e`, [viewName])).rows[0].e as boolean;

    beforeAll(async () => {
        jest.spyOn(console, 'log').mockImplementation(() => {});
        pool = createTestPool();
        workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syncviews-it-'));

        await pool.query(`CREATE TABLE ${table} (id INT PRIMARY KEY, label TEXT)`);
        await pool.query(`INSERT INTO ${table} VALUES (1, 'a'), (2, 'b')`);

        writeSql(upToDate, `SELECT id FROM ${table}`);
        writeSql(stale, `SELECT id FROM ${table}`);
        writeSql(dependent, `SELECT count(*)::int AS n FROM ${stale}`);
        writeSql(missing, `SELECT 1 AS x`);
        writeSql(removed, `SELECT 1 AS x`);
        await create([upToDate, stale, dependent, removed]);

        writeSql(stale, `SELECT id, label FROM ${table}`); // .sql modifié après la création

        // Ordre du registre = ordre de création ; `removed` n'y est plus.
        registry = {
            [upToDate]: { domain: 'd1', sqlPath: sqlPath(upToDate) },
            [stale]: { domain: 'd1', sqlPath: sqlPath(stale) },
            [dependent]: { domain: 'd2', sqlPath: sqlPath(dependent) },
            [missing]: { domain: 'd2', sqlPath: sqlPath(missing) },
        };
    });

    afterAll(async () => {
        for (const viewName of [reader, removedRead, dependent, stale, upToDate, missing, removed]) {
            await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${viewName} CASCADE`);
        }
        await pool.query(`DROP TABLE IF EXISTS ${table}`);
        await pool.end();
        fs.rmSync(workDir, { recursive: true, force: true });
        jest.restoreAllMocks();
    });

    it('planSync liste la vue retirée et les vues à créer ou recréer', async () => {
        const plan = await planSync(pool, registry, [prefix]);

        expect(plan.removed).toEqual([removed]);
        expect(plan.late.map(check => [check.viewName, check.status])).toEqual([[stale, 'stale'], [missing, 'missing']]);
    });

    it('syncViews supprime, crée et recrée, puis tout est à jour', async () => {
        const result = await syncViews(pool, registry, silent, [prefix]);

        expect(result.dropped).toEqual([removed]);
        expect(result.recreated).toEqual([stale, dependent, missing]); // dependent : emportée par le CASCADE
        expect(await exists(removed)).toBe(false);
        expect((await checkViews(pool, registry)).every(check => check.status === 'up_to_date')).toBe(true);
        expect((await pool.query(`SELECT id, label FROM ${stale} ORDER BY id`)).rows).toEqual([{ id: 1, label: 'a' }, { id: 2, label: 'b' }]);
        expect((await pool.query(`SELECT n FROM ${dependent}`)).rows).toEqual([{ n: 2 }]);
    });

    it('relancé sans changement, il ne fait rien', async () => {
        expect(await syncViews(pool, registry, silent, [prefix])).toEqual({ dropped: [], recreated: [] });
    });

    it('une vue retirée encore lue par une autre vue : échec, rien n\'est supprimé', async () => {
        writeSql(removedRead, `SELECT 1 AS x`);
        writeSql(reader, `SELECT x FROM ${removedRead}`);
        await create([removedRead, reader]);
        const withReader = { ...registry, [reader]: { domain: 'd2', sqlPath: sqlPath(reader) } };

        await expect(syncViews(pool, withReader, silent, [prefix])).rejects.toThrow(/d[eé]pend/i);

        expect(await exists(removedRead)).toBe(true);
        expect(await exists(reader)).toBe(true);
        expect(await findRemovedViews(pool, withReader, [prefix])).toEqual([removedRead]);
    });
});
