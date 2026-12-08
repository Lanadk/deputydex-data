import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_deputes_stats_votes, participation : dénominateur = scrutins tenus pendant
// le mandat, moins les non-votes statutaires — pas les lignes de vote du député
// (l'open data ne liste pas les absents). Législature fictive 97, en 2001.
const LEG = 97;
const D1 = 'PA_IT_SV_1';
const D2 = 'PA_IT_SV_2';
const D3 = 'PA_IT_SV_3';
const VUE = path.join(aggregationScriptsDir('deputes'), 'agg_deputes_stats_votes.sql');

describe('agg_deputes_stats_votes : participation (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-sv-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_deputes_stats_votes CASCADE`);
        await pool.query(`DELETE FROM votes_deputes WHERE scrutin_uid LIKE 'VT_IT_SV%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_SV%'`);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2, $3)`, [D1, D2, D3]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_SV%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2, $3)`, [D1, D2, D3]);
    }

    const mandat = (uid: string, acteur: string, debut: string, fin: string | null, type = 'ASSEMBLEE') =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $7, $4, $5, $4, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_SV_AN', $6, $3)`,
            [uid, acteur, LEG, debut, fin, h(uid), type]);

    const scrutin = (uid: string, date: string, type: string | null = null) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot) VALUES ($1, $2, $3, $4, $5)`,
            [uid, date, type, h(uid), LEG]);

    const vote = (scrutinUid: string, acteur: string, position: string, opts: { delegation?: boolean; cause?: string } = {}) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, position, par_delegation, cause_position, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [scrutinUid, acteur, position, opts.delegation ?? null, opts.cause ?? null, h(`${scrutinUid}-${acteur}`), LEG]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const d of [D1, D2, D3]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(`d-${d}`), LEG]);
        }
        // D1 et D2 : députés en janvier 2001 seulement.
        await mandat('PM_IT_SV_1', D1, '2001-01-01', '2001-01-31');
        await mandat('PM_IT_SV_2', D2, '2001-01-01', '2001-01-31');

        // Quatre scrutins pendant le mandat, un après (février).
        await scrutin('VT_IT_SV_1', '2001-01-05');
        await scrutin('VT_IT_SV_2', '2001-01-10');
        await scrutin('VT_IT_SV_3', '2001-01-15');
        await scrutin('VT_IT_SV_4', '2001-01-20');
        await scrutin('VT_IT_SV_5', '2001-02-05');
        // Une motion de censure pendant le mandat : hors participation.
        await scrutin('VT_IT_SV_MOC', '2001-01-25', 'MOC');

        // D1 : vote le 1er, vote par délégation le 2e, préside la séance du 3e (non-votant
        // statutaire), absent au 4e (aucune ligne, comme dans l'open data).
        await vote('VT_IT_SV_1', D1, 'pour');
        await vote('VT_IT_SV_2', D1, 'contre', { delegation: true });
        await vote('VT_IT_SV_3', D1, 'non_votant', { cause: 'PSE' });
        // D2 : aucun vote.
        // D3 : ministre du 8 au 12 (le 2e scrutin n'est pas attendu), puis de retour sur
        // son siège ; vote aux 1er et 4e, à la censure, et au scrutin de février (après
        // son mandat : ligne comptée dans total_votes, pas dans la participation).
        await mandat('PM_IT_SV_3', D3, '2001-01-01', '2001-01-31');
        await mandat('PM_IT_SV_3_GOUV', D3, '2001-01-08', '2001-01-12', 'GOUVERNEMENT');
        await vote('VT_IT_SV_1', D3, 'pour');
        await vote('VT_IT_SV_4', D3, 'pour');
        await vote('VT_IT_SV_MOC', D3, 'pour');
        await vote('VT_IT_SV_5', D3, 'pour');

        await runSqlFile(pool, VUE);
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    const ligne = async (depute: string) =>
        (await pool.query(
            `SELECT total_votes::int, total_non_votants::int, scrutins_mandat, non_votants_statutaires, votes_exprimes,
                    votes_par_delegation, taux_participation::float
             FROM agg_deputes_stats_votes WHERE depute_uid = $1 AND legislature = $2`, [depute, LEG])).rows[0];

    it('dénominateur : scrutins pendant le mandat moins les non-votes statutaires ; délégations comptées', async () => {
        // 2 votes exprimés (dont 1 par délégation) sur 4 scrutins du mandat − 1 présidence de séance = 3.
        expect(await ligne(D1)).toEqual({
            total_votes: 3,
            total_non_votants: 1,
            scrutins_mandat: 4,
            non_votants_statutaires: 1,
            votes_exprimes: 2,
            votes_par_delegation: 1,
            taux_participation: 66.7,
        });
    });

    it('un député en mandat sans aucune ligne de vote a une ligne, à 0 %', async () => {
        expect(await ligne(D2)).toEqual({
            total_votes: 0,
            total_non_votants: 0,
            scrutins_mandat: 4,
            non_votants_statutaires: 0,
            votes_exprimes: 0,
            votes_par_delegation: 0,
            taux_participation: 0,
        });
    });

    it('ministre quelques jours, censure, vote hors mandat : rien de cela dans la participation', async () => {
        // Attendus : 1er, 3e, 4e (le 2e pendant le Gouvernement, la censure et février exclus).
        expect(await ligne(D3)).toEqual({
            total_votes: 4,
            total_non_votants: 0,
            scrutins_mandat: 3,
            non_votants_statutaires: 0,
            votes_exprimes: 2,
            votes_par_delegation: 0,
            taux_participation: 66.7,
        });
    });
});
