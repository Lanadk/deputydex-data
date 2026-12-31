import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';
import { VIEWS as REUNIONS_VIEWS } from '../reunions/aggregation-oneshot';
import { VIEWS as DEBATS_VIEWS } from '../debats/aggregation-oneshot';
import { VIEWS as SCRUTINS_VIEWS } from '../scrutins/aggregation-oneshot';
import { VIEWS as PRESENCE_VIEWS } from '../presence/aggregation-oneshot';
import { VIEWS as BADGES_VIEWS } from './aggregation-oneshot';

// Badges de groupe sur deux législatures fictives (93 en 2011, 94 en 2012) :
// le groupe ITA siége dans les deux, ITB dans la première seulement.
const L1 = 93;
const L2 = 94;
const A = 'PA_IT_BG_A';
const B = 'PA_IT_BG_B';
const A1 = 'PO_IT_BG_A1';
const A2 = 'PO_IT_BG_A2';
const B1 = 'PO_IT_BG_B1';
const GROUPS: Array<[string, string, number]> = [[A1, 'ITA', L1], [A2, 'ITA', L2], [B1, 'ITB', L1]];

const CHAIN: Array<[string, readonly string[]]> = [
    ['reunions', REUNIONS_VIEWS],
    ['debats', DEBATS_VIEWS],
    ['scrutins', SCRUTINS_VIEWS],
    ['presence', PRESENCE_VIEWS],
    ['badges', BADGES_VIEWS],
];
const ALL_VIEWS = CHAIN.flatMap(([, views]) => views);

describe('badges des groupes : agg_groupes_badges (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-bg-${s}`;

    async function cleanUp() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${[...ALL_VIEWS].reverse().join(', ')} CASCADE`);
        await pool.query(`DELETE FROM amendements WHERE uid LIKE 'AM_IT_BG%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_BG%'`);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2)`, [A, B]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_BG%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2)`, [A, B]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2, $3)`, [A1, A2, B1]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2, $3)`, [A1, A2, B1]);
        await pool.query(`DELETE FROM ref_groupes_badges`);
        await pool.query(`DELETE FROM param_current_legislatures WHERE number = $1`, [L2]);
        await pool.query(`DELETE FROM param_legislatures WHERE number = $1`, [L2]);
    }

    const addMembership = (acteur: string, groupe: string, leg: number, start: string, end: string) =>
        pool.query(
            `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $3)`, [acteur, groupe, leg, start, end, h(`${groupe}-${acteur}-${start}`)]);

    const addMandat = (acteur: string, leg: number) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 'ASSEMBLEE', $4, $5, $4, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_BG_AN', $6, $3)`,
            [`PM_IT_BG_${leg}_${acteur}`, acteur, leg, leg === L1 ? '2011-01-01' : '2012-01-01',
                leg === L1 ? '2011-12-31' : '2012-12-31', h(`m-${leg}-${acteur}`)]);

    const addVote = (n: number, acteur: string, groupe: string, leg: number) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, groupe_id, position, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 'pour', $4, $5)`, [`VT_IT_BG_${n}`, acteur, groupe, h(`v-${n}-${acteur}`), leg]);

    async function addScrutin(n: number, day: string, leg: number, groups: Array<[string, number, number]>) {
        const uid = `VT_IT_BG_${n}`;
        await pool.query(
            `INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, resultat_code, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, 'SPO', $3, $4, $5, $5::int)`, [uid, day, 'adopt\u00e9', h(uid), leg]);
        for (const [groupe, pour, contre] of groups) {
            await pool.query(
                `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, $4, $5, 0, $6, $3)`, [uid, groupe, leg, pour, contre, h(`${uid}-${groupe}`)]);
        }
    }

    const addAmendment = (n: number, day: string, leg: number) =>
        pool.query(
            `INSERT INTO amendements (uid, acteur_uid, type_auteur, date_depot, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, $3, $4, $5, $6, $6::int)`, [`AM_IT_BG_${n}`, A, 'D\u00e9put\u00e9', day, h(`am-${n}`), leg]);

    beforeAll(async () => {
        pool = createTestPool();
        await cleanUp();

        const thresholds: Array<[string, string, number, number]> = [
            ['united', 'percent', 98, 2], ['workshop', 'count', 2, 0], ['institution', 'count', 2, 0],
            ['full-house', 'rank', 1, 1], ['opposition', 'percent', 50, 1],
        ];
        for (const [index, [badge, unit, threshold, minBase]] of thresholds.entries()) {
            await pool.query(
                `INSERT INTO ref_groupes_badges (badge, label, description, shape, threshold, unit, min_base, display_order)
                 VALUES ($1, $2, $3, 'etoile', $4, $5, $6, $7)`, [badge, badge, badge, threshold, unit, minBase, index]);
        }
        for (const [groupe, code, leg] of GROUPS) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`,
                [groupe, h(groupe), leg]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code) VALUES ($1, $2, $3)`,
                [groupe, leg, code]);
        }
        for (const a of [A, B]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(a), L1]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(`d-${a}`), L1]);
        }
        // La 94e législature est en cours, la 93e est terminée.
        await pool.query(`INSERT INTO param_legislatures (number) VALUES ($1)`, [L2]);
        await pool.query(
            `INSERT INTO param_current_legislatures (legislature_id, number)
             SELECT id, number FROM param_legislatures WHERE number = $1`, [L2]);
        for (const [acteur, leg] of [[A, L1], [A, L2], [B, L1]] as Array<[string, number]>) {
            await addMandat(acteur, leg);
        }
        // Deux affiliations de A au même groupe se touchent le 1er mars 2011.
        await addMembership(A, A1, L1, '2011-01-01', '2011-03-01');
        await addMembership(A, A1, L1, '2011-03-01', '2011-12-31');
        await addMembership(A, A2, L2, '2012-01-01', '2012-12-31');
        await addMembership(B, B1, L1, '2011-01-01', '2011-12-31');

        // ITA unanime dans les deux législatures ; ITB partagé (8 contre 1).
        await addScrutin(1, '2011-01-05', L1, [[A1, 8, 0], [B1, 8, 1]]);
        await addScrutin(2, '2011-01-12', L1, [[A1, 8, 0], [B1, 8, 1]]);
        await addScrutin(3, '2012-02-07', L2, [[A2, 8, 0]]);
        await addScrutin(4, '2012-02-08', L2, [[A2, 8, 0]]);

        // Participation en 93e : A vote aux deux scrutins de janvier (ITA en tête),
        // puis B seul aux quatre de février (ITB en tête à la fin). En 94e, seul A.
        for (const n of [5, 6, 7, 8]) {
            await addScrutin(n, `2011-02-0${n}`, L1, [[A1, 8, 0], [B1, 8, 1]]);
            await addVote(n, B, B1, L1);
        }
        // Mars 2011, vote d'ensemble : ITA se partage en deux (sa part alignée tombe sous
        // le seuil avant la fin de la 93e), ITB vote contre.
        await addScrutin(9, '2011-03-02', L1, [[A1, 4, 4], [B1, 1, 8]]);
        await pool.query(`UPDATE scrutins SET titre = 'l''ensemble du projet de loi it' WHERE uid = 'VT_IT_BG_9'`);

        await addVote(1, A, A1, L1);
        await addVote(2, A, A1, L1);
        await addVote(1, B, B1, L1);
        await addVote(3, A, A2, L2);

        await addAmendment(1, '2011-03-01', L1);
        await addAmendment(2, '2012-05-09', L2);
        await addAmendment(3, '2012-05-10', L2);
        await addAmendment(4, '2012-05-11', L2);

        for (const [domain, views] of CHAIN) {
            for (const view of views) {
                await runSqlFile(pool, path.join(aggregationScriptsDir(domain), `${view}.sql`));
            }
        }
    }, 120_000);

    afterAll(async () => {
        await cleanUp();
        await pool.end();
    });

    const badge = async (code: string, name: string) => {
        const { rows } = await pool.query(
            `SELECT earned_on::text AS earned_on, legislature, current_value::float8 AS value, times_earned, history
             FROM agg_groupes_badges WHERE groupe_code = $1 AND badge = $2`, [code, name]);
        return rows[0];
    };

    it('ne juge un taux que sur la valeur finale d\'une législature terminée', async () => {
        // 100 % en janvier 2011, sous les 98 % à la fin de la 93e ; 100 % dans la 94e, en cours.
        expect(await badge('ITA', 'united')).toEqual(
            { earned_on: null, legislature: L2, value: 100, times_earned: 0, history: null });
        // Atteint à la fin d'une législature terminée : obtenu, à la date de sa dernière mesure.
        expect(await badge('ITB', 'opposition')).toEqual({
            earned_on: '2011-03-02', legislature: L1, value: 100, times_earned: 1,
            history: [{ legislature: L1, earnedOn: '2011-03-02', value: 100 }],
        });
    });

    it('donne la dernière mesure du groupe qui n\'atteint pas le seuil', async () => {
        expect(await badge('ITB', 'united')).toEqual(
            { earned_on: null, legislature: L1, value: 88.8, times_earned: 0, history: null });
    });

    it('compte chaque amendement une fois, et une obtention par seuil franchi', async () => {
        // Quatre amendements, seuil 2 : le premier, déposé le jour commun aux deux affiliations, ne compte qu'une fois.
        expect(await badge('ITA', 'workshop')).toEqual(
            { earned_on: '2012-05-09', legislature: L2, value: 4, times_earned: 2, history: null });
    });

    it('ne juge un classement que sur la place finale d\'une législature terminée', async () => {
        // ITA : en tête fin janvier 2011, deuxième à la fin, premier de la 94e encore en cours.
        expect(await badge('ITA', 'full-house')).toEqual(
            { earned_on: null, legislature: L2, value: 1, times_earned: 0, history: null });
        expect(await badge('ITB', 'full-house')).toEqual({
            earned_on: '2011-03-02', legislature: L1, value: 1, times_earned: 1,
            history: [{ legislature: L1, earnedOn: '2011-03-02', value: 1 }],
        });
    });

    it('cumule les législatures d\'un même code', async () => {
        expect(await badge('ITA', 'institution')).toMatchObject({ earned_on: '2012-01-01', value: 2, times_earned: 1 });
        expect(await badge('ITB', 'institution')).toMatchObject({ earned_on: null, value: 1, times_earned: 0 });
    });
});
