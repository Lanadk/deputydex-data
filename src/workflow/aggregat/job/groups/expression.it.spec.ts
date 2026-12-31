import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_groupes_stats_expression_votes : suffrages exprimés (pour + contre)
// rapportés aux votes (pour + contre + abstentions). Non-votants et champ
// non_votants_volontaires (copie des abstentions dans l'open data) ignorés ;
// motions de censure et Congrès exclus.
// Législature fictive 93.
const LEG = 93;
const GA = 'PO_IT_EX_A';
const GB = 'PO_IT_EX_B';
const VUE = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_expression_votes.sql');

describe('agg_groupes_stats_expression_votes (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-ex-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_expression_votes CASCADE`);
        await pool.query(`DELETE FROM scrutins_groupes_agregats WHERE scrutin_uid LIKE 'VT_IT_EX%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_EX%'`);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2)`, [GA, GB]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2)`, [GA, GB]);
    }

    const scrutin = (uid: string, type: string = 'SPO') =>
        pool.query(
            `INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, '2001-03-01', $2, $3, $4, $4::int)`,
            [uid, type, h(uid), LEG]);

    // non_votants_volontaires recopie les abstentions, comme dans l'open data.
    const decompte = (scrutinUid: string, groupe: string, pour: number, contre: number, abstentions: number, nonVotants: number) =>
        pool.query(
            `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, non_votants, non_votants_volontaires, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $6, $8, $3)`,
            [scrutinUid, groupe, LEG, pour, contre, abstentions, nonVotants, h(`${scrutinUid}-${groupe}`)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const [g, code] of [[GA, 'GA'], [GB, 'GB']]) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [g, h(g), LEG]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [g, LEG, code]);
        }

        // 1 : A 6 pour, 1 contre, 3 abstentions, 1 non-votant (président de séance).
        await scrutin('VT_IT_EX_1');
        await decompte('VT_IT_EX_1', GA, 6, 1, 3, 1);
        await decompte('VT_IT_EX_1', GB, 0, 4, 0, 0);
        // 2 (scrutin solennel) : A 2 contre ; B aucun vote, 2 non-votants (ministres).
        await scrutin('VT_IT_EX_2', 'SPS');
        await decompte('VT_IT_EX_2', GA, 0, 2, 0, 0);
        await decompte('VT_IT_EX_2', GB, 0, 0, 0, 2);
        // 3 : B 1 pour, 1 abstention.
        await scrutin('VT_IT_EX_3');
        await decompte('VT_IT_EX_3', GA, 0, 0, 0, 0);
        await decompte('VT_IT_EX_3', GB, 1, 0, 1, 0);
        // 4 : motion de censure, exclue.
        await scrutin('VT_IT_EX_4', 'MOC');
        await decompte('VT_IT_EX_4', GA, 9, 0, 0, 0);
        // 5 : Congrès, exclu.
        await scrutin('VT_IT_EX_5', 'SSG');
        await decompte('VT_IT_EX_5', GB, 0, 0, 7, 0);

        await runSqlFile(pool, VUE);
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('suffrages exprimés / votes, sans non-votants, censures ni Congrès', async () => {
        const rows = (await pool.query(
            `SELECT code, nb_scrutins::int scrutins, nb_votes::int votes, nb_suffrages_exprimes::int exprimes,
                    nb_abstentions::int abstentions, taux_expression_votes::float taux
             FROM agg_groupes_stats_expression_votes WHERE legislature = $1 ORDER BY code`, [LEG])).rows;
        expect(rows).toEqual([
            // A : scrutins 1 et 2 ; 9 exprimés sur 12 votes.
            { code: 'GA', scrutins: 2, votes: 12, exprimes: 9, abstentions: 3, taux: 75 },
            // B : scrutins 1 et 3 (2 sans vote) ; 5 exprimés sur 6 votes.
            { code: 'GB', scrutins: 2, votes: 6, exprimes: 5, abstentions: 1, taux: 83.33 },
        ]);
    });
});
