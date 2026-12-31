import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_groupes_stats_proximite_votes_legislature / _mensuelle : position d'un
// groupe recalculée depuis les décomptes ; égalités, groupes sans vote exprimé,
// motions de censure et Congrès exclus ; aucun seuil de votants.
// Législature fictive 92, janvier et février 2001.
const LEG = 92;
const GA = 'PO_IT_PX_A';
const GB = 'PO_IT_PX_B';
const GC = 'PO_IT_PX_C';
const VUE_LEG = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_proximite_votes_legislature.sql');
const VUE_MOIS = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_proximite_votes_mensuelle.sql');

describe('agg_groupes_stats_proximite_votes (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-px-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_proximite_votes_legislature CASCADE`);
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_proximite_votes_mensuelle CASCADE`);
        await pool.query(`DELETE FROM scrutins_groupes_agregats WHERE scrutin_uid LIKE 'VT_IT_PX%'`);
        await pool.query(`DELETE FROM scrutins_groupes WHERE scrutin_uid LIKE 'VT_IT_PX%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_PX%'`);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2, $3)`, [GA, GB, GC]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2, $3)`, [GA, GB, GC]);
    }

    const scrutin = (uid: string, date: string, type: string = 'SPO') =>
        pool.query(
            `INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

    // Décompte du groupe, et position publiée par l'AN, volontairement fausse
    // (« pour » partout, comme quand aucun membre ne vote) : la vue doit l'ignorer.
    const decompte = async (scrutinUid: string, groupe: string, pour: number, contre: number, abstentions: number) => {
        await pool.query(
            `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, non_votants, non_votants_volontaires, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, 0, 0, $7, $3)`,
            [scrutinUid, groupe, LEG, pour, contre, abstentions, h(`a-${scrutinUid}-${groupe}`)]);
        await pool.query(
            `INSERT INTO scrutins_groupes (scrutin_uid, groupe_id, groupe_legislature, nombre_membres, position_majoritaire, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 20, 'pour', $4, $3)`,
            [scrutinUid, groupe, LEG, h(`g-${scrutinUid}-${groupe}`)]);
    };

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const [g, code] of [[GA, 'GA'], [GB, 'GB'], [GC, 'GC']]) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [g, h(g), LEG]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [g, LEG, code]);
        }

        // 1 (janvier) : A pour, B pour, C contre.
        await scrutin('VT_IT_PX_1', '2001-01-05');
        await decompte('VT_IT_PX_1', GA, 10, 2, 0);
        await decompte('VT_IT_PX_1', GB, 8, 1, 0);
        await decompte('VT_IT_PX_1', GC, 0, 5, 0);
        // 2 (janvier) : A pour sur un seul vote (aucun seuil), B contre, C sans vote exprimé.
        await scrutin('VT_IT_PX_2', '2001-01-10');
        await decompte('VT_IT_PX_2', GA, 1, 0, 0);
        await decompte('VT_IT_PX_2', GB, 0, 3, 1);
        await decompte('VT_IT_PX_2', GC, 0, 0, 0);
        // 3 (janvier) : A à égalité (pas de position), B et C abstention.
        await scrutin('VT_IT_PX_3', '2001-01-15');
        await decompte('VT_IT_PX_3', GA, 2, 2, 0);
        await decompte('VT_IT_PX_3', GB, 0, 0, 4);
        await decompte('VT_IT_PX_3', GC, 0, 0, 2);
        // 4 (janvier) : motion de censure, exclue.
        await scrutin('VT_IT_PX_4', '2001-01-20', 'MOC');
        await decompte('VT_IT_PX_4', GA, 5, 0, 0);
        await decompte('VT_IT_PX_4', GB, 3, 0, 0);
        // 5 (février) : A contre (2 pour, 13 contre), B contre, C pour.
        await scrutin('VT_IT_PX_5', '2001-02-07');
        await decompte('VT_IT_PX_5', GA, 2, 13, 0);
        await decompte('VT_IT_PX_5', GB, 0, 4, 0);
        await decompte('VT_IT_PX_5', GC, 4, 0, 0);
        // 6 (février) : Congrès, exclu.
        await scrutin('VT_IT_PX_6', '2001-02-12', 'SSG');
        await decompte('VT_IT_PX_6', GA, 6, 0, 0);
        await decompte('VT_IT_PX_6', GC, 3, 0, 0);

        await runSqlFile(pool, VUE_LEG);
        await runSqlFile(pool, VUE_MOIS);
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('législature : positions recalculées, égalités, groupes muets, censures et Congr�s exclus', async () => {
        const rows = (await pool.query(
            `SELECT groupe_a_code a, groupe_b_code b, nb_scrutins_communs::int communs, nb_scrutins_alignes::int alignes, taux_proximite::float taux
             FROM agg_groupes_stats_proximite_votes_legislature WHERE legislature = $1 ORDER BY 1, 2`, [LEG])).rows;
        expect(rows).toEqual([
            // A-B : 1 oui, 2 non, 3 sans A, 5 oui.
            { a: 'GA', b: 'GB', communs: 3, alignes: 2, taux: 0.6667 },
            // A-C : 1 non, 2 sans C, 3 sans A, 5 non.
            { a: 'GA', b: 'GC', communs: 2, alignes: 0, taux: 0 },
            // B-C : 1 non, 2 sans C, 3 oui, 5 non.
            { a: 'GB', b: 'GC', communs: 3, alignes: 1, taux: 0.3333 },
        ]);
    });

    it('mensuelle : découpage par mois, la somme redonne la législature', async () => {
        const rows = (await pool.query(
            `SELECT to_char(mois, 'YYYY-MM') mois, groupe_a_code a, groupe_b_code b,
                    nb_scrutins_communs::int communs, nb_scrutins_alignes::int alignes, taux_proximite::float taux
             FROM agg_groupes_stats_proximite_votes_mensuelle WHERE legislature = $1 ORDER BY 1, 2, 3`, [LEG])).rows;
        expect(rows).toEqual([
            { mois: '2001-01', a: 'GA', b: 'GB', communs: 2, alignes: 1, taux: 0.5 },
            { mois: '2001-01', a: 'GA', b: 'GC', communs: 1, alignes: 0, taux: 0 },
            { mois: '2001-01', a: 'GB', b: 'GC', communs: 2, alignes: 1, taux: 0.5 },
            { mois: '2001-02', a: 'GA', b: 'GB', communs: 1, alignes: 1, taux: 1 },
            { mois: '2001-02', a: 'GA', b: 'GC', communs: 1, alignes: 0, taux: 0 },
            { mois: '2001-02', a: 'GB', b: 'GC', communs: 1, alignes: 0, taux: 0 },
        ]);
    });
});
