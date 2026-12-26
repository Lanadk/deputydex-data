import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_assemblee_parite_mensuelle sur une législature fictive terminée, du
// 1er janvier au 15 avril 2001 : un homme tout du long, un homme jusqu'au
// 28 février, et la femme qui le remplace au 1er mars alors que son mandat est
// daté du 1er janvier (comme l'Assemblée date ceux des suppléants).
const LEG = 94;
const id = (n: string) => `PA_IT_PARITE_${n}`;
const VIEW = 'agg_assemblee_parite_mensuelle';

describe('part des femmes au fil de la législature (integration)', () => {
    let pool: Pool;

    async function cleanUp() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${VIEW}`);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_PARITE%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid LIKE 'PA_IT_PARITE%'`);
        await pool.query(`DELETE FROM param_legislatures WHERE number = $1`, [LEG]);
    }

    async function insertDepute(n: string, civilite: string, startDate: string, takeOfficeDate: string | null, endDate: string) {
        await pool.query(
            `INSERT INTO acteurs (uid, civilite, row_hash, legislature_snapshot) VALUES ($1, $2, $4, $3)`,
            [id(n), civilite, LEG, `it-parite-${n}`]);
        await pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, mandature_date_prise_fonction, date_fin,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 'ASSEMBLEE', $4, $5, $6, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_PARITE_AN', $7, $3)`,
            [`PM_IT_PARITE_${n}`, id(n), LEG, startDate, takeOfficeDate, endDate, `it-parite-${n}`]);
    }

    beforeAll(async () => {
        pool = createTestPool();
        await cleanUp();
        await pool.query(
            `INSERT INTO param_legislatures (number, start_date, end_date) VALUES ($1, '2001-01-01', '2001-04-15')`, [LEG]);
        await insertDepute('A', 'M.', '2001-01-01', null, '2001-04-15');
        await insertDepute('B', 'M.', '2001-01-01', null, '2001-02-28');
        await insertDepute('C', 'Mme', '2001-01-01', '2001-03-01', '2001-04-15');
        await runSqlFile(pool, path.join(aggregationScriptsDir('acteurs'), `${VIEW}.sql`));
    });

    afterAll(async () => {
        await cleanUp();
        await pool.end();
    });

    it('un point au premier jour, à chaque 1er du mois et au dernier jour, à partir de la prise de fonction', async () => {
        const { rows } = await pool.query(
            `SELECT to_char(date_point, 'MM-DD') AS jour, nb_deputes, nb_femmes, pct_femmes::float AS pct, terminee
             FROM ${VIEW} WHERE legislature = $1 ORDER BY date_point`, [LEG]);

        expect(rows.map((r) => [r.jour, r.nb_deputes, r.nb_femmes, r.pct])).toEqual([
            ['01-01', 2, 0, 0],
            ['02-01', 2, 0, 0],
            ['03-01', 2, 1, 50],
            ['04-01', 2, 1, 50],
            ['04-15', 2, 1, 50],
        ]);
        expect(rows.every((r) => r.terminee)).toBe(true);
    });

    it('la moyenne compte chaque député au prorata du temps passé', async () => {
        // 46 jours de femme sur 105 + 59 + 46 jours de mandat.
        const { rows } = await pool.query(
            `SELECT DISTINCT pct_femmes_moyen::float AS average FROM ${VIEW} WHERE legislature = $1`, [LEG]);

        expect(rows).toEqual([{ average: 21.9 }]);
    });
});