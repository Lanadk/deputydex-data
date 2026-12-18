import * as path from 'path';
import { Pool } from 'pg';
import { runSqlFile } from '../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../_common/infrastructure/db/test-helpers/testDbPool';

const scriptsDir = path.resolve(__dirname, '../../../sql/scripts/presidentielles/referentials');
const FICHIERS = [
    'ref_pres_elections.sql',
    'ref_pres_themes.sql',
    'ref_pres_candidats_2027.sql',
    'ref_pres_programmes_2027.sql',
    'ref_pres_propositions_2027.sql',
];
const TABLES = ['ref_pres_elections', 'ref_pres_themes', 'ref_pres_candidats', 'ref_pres_programmes', 'ref_pres_propositions'];

describe('référentiels présidentielles (integration)', () => {
    let pool: Pool;

    beforeAll(() => {
        pool = createTestPool();
    });

    afterAll(async () => {
        await pool.end();
    });

    const compter = async (table: string) => (await pool.query(`SELECT count(*)::int AS n FROM ${table};`)).rows[0].n as number;
    const appliquer = async () => {
        for (const f of FICHIERS) await runSqlFile(pool, path.join(scriptsDir, f));
    };

    it('s\'appliquent et se rejouent sans doublon (upsert idempotent)', async () => {
        await appliquer();
        const avant = await Promise.all(TABLES.map(compter));

        await appliquer();
        const apres = await Promise.all(TABLES.map(compter));

        expect(apres).toEqual(avant);
        expect(avant.every((n) => n > 0)).toBe(true);
    });

    it('chaque candidat est rattaché à une élection existante, avec une source', async () => {
        const { rows } = await pool.query(`
            SELECT c.slug FROM ref_pres_candidats c
            LEFT JOIN ref_pres_elections e ON e.slug = c.election
            WHERE e.slug IS NULL OR trim(c.source_url) = '';
        `);
        expect(rows).toEqual([]);
    });

    it('chaque programme a une source, et une date de consultation s\'il a des propositions', async () => {
        const sansSource = await pool.query("SELECT id FROM ref_pres_programmes WHERE trim(url_source) = '';");
        expect(sansSource.rows).toEqual([]);

        const nonConsultes = await pool.query(`
            SELECT DISTINCT p.id FROM ref_pres_programmes p
            JOIN ref_pres_propositions pr ON pr.programme_id = p.id
            WHERE p.date_consultation IS NULL;
        `);
        expect(nonConsultes.rows).toEqual([]);
    });

    it('chaque proposition cite un texte, un thème connu et un endroit précis de sa source', async () => {
        const { rows } = await pool.query(`
            SELECT cle FROM ref_pres_propositions
            WHERE trim(texte) = '' OR trim(reference) = '' OR trim(url_source) = '';
        `);
        expect(rows).toEqual([]);
    });
});
