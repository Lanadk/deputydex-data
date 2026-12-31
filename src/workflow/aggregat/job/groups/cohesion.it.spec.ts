import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_groupes_stats_cohesion_legislature / _mensuelle : part alignée et
// Agreement Index de Hix par scrutin, moyennes non pondérées ; seuil de
// 5 votants ; motions de censure et Congrès exclus.
// Législature fictive 90, janvier et février 2001.
const LEG = 90;
const GA = 'PO_IT_CO_A';
const GB = 'PO_IT_CO_B';
const VUE_LEG = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_cohesion_legislature.sql');
const VUE_MOIS = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_cohesion_mensuelle.sql');

describe('agg_groupes_stats_cohesion (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-co-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_cohesion_legislature CASCADE`);
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_cohesion_mensuelle CASCADE`);
        await pool.query(`DELETE FROM scrutins_groupes_agregats WHERE scrutin_uid LIKE 'VT_IT_CO%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_CO%'`);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2)`, [GA, GB]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2)`, [GA, GB]);
    }

    const scrutin = (uid: string, date: string, type: string = 'SPO') =>
        pool.query(
            `INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

    const decompte = (scrutinUid: string, groupe: string, pour: number, contre: number, abstentions: number) =>
        pool.query(
            `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, non_votants, non_votants_volontaires, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, 0, $6, $7, $3)`,
            [scrutinUid, groupe, LEG, pour, contre, abstentions, h(`a-${scrutinUid}-${groupe}`)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const [g, code] of [[GA, 'GA'], [GB, 'GB']]) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [g, h(g), LEG]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [g, LEG, code]);
        }

        // 1 (janvier, SPO) : GA 8 / 2 / 0 → part 0,8, AI (8 - 1) / 10 = 0,7.
        //                    GB 5 / 0 / 0 → part 1, AI 1.
        await scrutin('VT_IT_CO_1', '2001-01-05');
        await decompte('VT_IT_CO_1', GA, 8, 2, 0);
        await decompte('VT_IT_CO_1', GB, 5, 0, 0);
        // 2 (janvier, SPS) : GA 4 / 3 / 3 → part 0,4, AI (4 - 3) / 10 = 0,1.
        //                    GB 2 / 1 / 0 → 3 votants, sous le seuil de 5 : exclu.
        await scrutin('VT_IT_CO_2', '2001-01-10', 'SPS');
        await decompte('VT_IT_CO_2', GA, 4, 3, 3);
        await decompte('VT_IT_CO_2', GB, 2, 1, 0);
        // 3 (janvier) : motion de censure, exclue (elle compterait pour 1).
        await scrutin('VT_IT_CO_3', '2001-01-20', 'MOC');
        await decompte('VT_IT_CO_3', GA, 6, 0, 0);
        await decompte('VT_IT_CO_3', GB, 5, 0, 0);
        // 4 (février, SPO) : GA 3 / 3 / 0, égalité → part 0,5, AI (3 - 1,5) / 6 = 0,25.
        //                    GB 0 / 6 / 2 → part 0,75, AI (6 - 1) / 8 = 0,625.
        await scrutin('VT_IT_CO_4', '2001-02-07');
        await decompte('VT_IT_CO_4', GA, 3, 3, 0);
        await decompte('VT_IT_CO_4', GB, 0, 6, 2);
        // 5 (février) : Congrès, exclu.
        await scrutin('VT_IT_CO_5', '2001-02-12', 'SSG');
        await decompte('VT_IT_CO_5', GA, 10, 0, 0);

        await runSqlFile(pool, VUE_LEG);
        await runSqlFile(pool, VUE_MOIS);
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    const colonnes = `nb_votes_eligibles::int eligibles, nb_votes_alignes::int alignes,
                      taux_alignement::float alignement, taux_cohesion::float cohesion`;

    it('législature : moyennes non pondérées, seuil de 5 votants, censures et Congrès exclus', async () => {
        const rows = (await pool.query(
            `SELECT code, nb_scrutins_couverts::int scrutins, ${colonnes}
             FROM agg_groupes_stats_cohesion_legislature WHERE legislature = $1 ORDER BY code`, [LEG])).rows;
        expect(rows).toEqual([
            // scrutins 1, 2, 4 : part (0,8 + 0,4 + 0,5) / 3, AI (0,7 + 0,1 + 0,25) / 3.
            { code: 'GA', scrutins: 3, eligibles: 26, alignes: 15, alignement: 0.5667, cohesion: 0.35 },
            // scrutins 1, 4 : part (1 + 0,75) / 2, AI (1 + 0,625) / 2.
            { code: 'GB', scrutins: 2, eligibles: 13, alignes: 11, alignement: 0.875, cohesion: 0.8125 },
        ]);
    });

    it('mensuelle : découpage par mois du scrutin', async () => {
        const rows = (await pool.query(
            `SELECT to_char(mois, 'YYYY-MM') mois, code, nb_scrutins_mois::int scrutins, ${colonnes}
             FROM agg_groupes_stats_cohesion_mensuelle WHERE legislature = $1 ORDER BY 1, 2`, [LEG])).rows;
        expect(rows).toEqual([
            { mois: '2001-01', code: 'GA', scrutins: 2, eligibles: 20, alignes: 12, alignement: 0.6, cohesion: 0.4 },
            { mois: '2001-01', code: 'GB', scrutins: 1, eligibles: 5, alignes: 5, alignement: 1, cohesion: 1 },
            { mois: '2001-02', code: 'GA', scrutins: 1, eligibles: 6, alignes: 3, alignement: 0.5, cohesion: 0.25 },
            { mois: '2001-02', code: 'GB', scrutins: 1, eligibles: 8, alignes: 6, alignement: 0.75, cohesion: 0.625 },
        ]);
    });
});
