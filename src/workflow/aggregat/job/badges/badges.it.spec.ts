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

// Badges sur un mini jeu de données : deux législatures fictives (93 en 2011,
// 94 en 2012), pour vérifier le cumul d'une législature à l'autre et les dates
// d'obtention. Seuils de test posés dans ref_deputes_badges.
const L1 = 93;
const L2 = 94;
const A = 'PA_IT_BADGE_A';
const B = 'PA_IT_BADGE_B';
const C = 'PA_IT_BADGE_C';
const D = 'PA_IT_BADGE_D';
const GROUP = 'PO_IT_BADGE_G';

const CHAIN: Array<[string, readonly string[]]> = [
    ['reunions', REUNIONS_VIEWS],
    ['debats', DEBATS_VIEWS],
    ['scrutins', SCRUTINS_VIEWS],
    ['presence', PRESENCE_VIEWS],
    ['badges', BADGES_VIEWS],
];
const ALL_VIEWS = CHAIN.flatMap(([, views]) => views);

// badge → [threshold, min_base]
const THRESHOLDS: Record<string, [number, number]> = {
    pillar: [10, 2],
    loyalist: [99, 3],
    rebel: [2, 0],
    'decisive-vote': [1, 5],
    writer: [3, 0],
    veteran: [2, 0],
    rapporteur: [1, 0],
};

describe('badges des députés : agg_deputes_badges (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-badge-${s}`;

    async function cleanUp() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${[...ALL_VIEWS].reverse().join(', ')} CASCADE`);
        for (const table of ['acte_rapporteur', 'acte_legislatif', 'dossier_parlementaire']) {
            await pool.query(`DELETE FROM ${table} WHERE row_hash LIKE 'it-badge-%'`);
        }
        await pool.query(`DELETE FROM amendements WHERE uid LIKE 'AM_IT_BADGE%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_BADGE%'`);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2, $3, $4)`, [A, B, C, D]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_BADGE%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2, $3, $4)`, [A, B, C, D]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id = $1`, [GROUP]);
        await pool.query(`DELETE FROM ref_deputes_badges`);
    }

    const addMandat = (acteur: string, leg: number, start: string, end: string) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 'ASSEMBLEE', $4, $5, $4, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_BADGE_AN', $6, $3)`,
            [`PM_IT_BADGE_${leg}_${acteur}`, acteur, leg, start, end, h(`${leg}-${acteur}`)]);

    // Un scrutin du groupe : ses décomptes, les votes des députés, et un résultat.
    async function addScrutin(n: number, day: string, leg: number, votes: Record<string, string>,
                           total: [number, number] = [100, 10]) {
        const uid = `VT_IT_BADGE_${n}`;
        await pool.query(
            `INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, resultat_code, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, 'SPO', 'adopté', $3, $4, $4::int)`, [uid, day, h(uid), leg]);
        await pool.query(
            `INSERT INTO scrutins_agregats (scrutin_uid, total_pour, total_contre, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5)`, [uid, total[0], total[1], h(`ag-${uid}`), leg]);
        // Groupe : 8 pour, 1 contre → majorité « pour », quel que soit le champ publié.
        await pool.query(
            `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 8, 1, 0, $4, $3)`, [uid, GROUP, leg, h(`ga-${uid}`)]);
        for (const [acteur, position] of Object.entries(votes)) {
            await pool.query(
                `INSERT INTO votes_deputes (scrutin_uid, depute_id, groupe_id, position, row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, $4, $5, $6)`, [uid, acteur, GROUP, position, h(`${uid}-${acteur}`), leg]);
        }
    }

    const addAmendment = (n: number, acteur: string, day: string, leg: number) =>
        pool.query(
            `INSERT INTO amendements (uid, acteur_uid, type_auteur, date_depot, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, 'Député', $3, $4, $5, $5::int)`, [`AM_IT_BADGE_${n}`, acteur, day, h(`am-${n}`), leg]);

    beforeAll(async () => {
        pool = createTestPool();
        await cleanUp();

        for (const [index, [badge, [threshold, minBase]]] of Object.entries(THRESHOLDS).entries()) {
            await pool.query(
                `INSERT INTO ref_deputes_badges (badge, label, description, shape, threshold, unit, min_base, display_order)
                 VALUES ($1, $2, $3, 'etoile', $4, 'count', $5, $6)`, [badge, badge, badge, threshold, minBase, index]);
        }
        await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`,
            [GROUP, h('g'), L1]);
        for (const a of [A, B, C, D]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(a), L1]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(`d-${a}`), L1]);
        }
        // A siège dans les deux législatures, B et C dans la première seulement.
        await addMandat(A, L1, '2011-01-01', '2011-12-31');
        await addMandat(A, L2, '2012-01-01', '2012-12-31');
        await addMandat(B, L1, '2011-01-01', '2011-12-31');
        await addMandat(C, L1, '2011-01-01', '2011-12-31');
        await addMandat(D, L1, '2011-01-01', '2011-12-31');
        // La 93e et la 94e sont terminées (aucune n'est dans param_current_legislatures).

        // Janvier 2011 : A suit le groupe, B vote contre, C est absent. Scrutin 2 serré (écart de 2).
        await addScrutin(1, '2011-01-05', L1, { [A]: 'pour', [B]: 'contre', [D]: 'pour' });
        await addScrutin(2, '2011-01-12', L1, { [A]: 'pour', [B]: 'contre', [D]: 'pour' }, [52, 50]);
        await addScrutin(3, '2011-01-19', L1, { [A]: 'pour', [D]: 'pour' });
        // Février 2012 (autre législature) : A vote contre deux fois.
        await addScrutin(4, '2012-02-07', L2, { [A]: 'contre' });
        await addScrutin(5, '2012-02-08', L2, { [A]: 'contre' });

        // Amendements de A : deux en 2011, le troisième en 2012 ; un d'avant les législatures couvertes, ignoré.
        await addAmendment(0, A, '1999-01-01', L1);
        await addAmendment(1, A, '2011-03-01', L1);
        await addAmendment(2, A, '2011-04-01', L1);
        await addAmendment(3, A, '2012-05-09', L2);
        await addAmendment(4, B, '2011-03-01', L1);

        // Mars 2011 : seul C vote, quatre fois. A, en tête en janvier (100 %),
        // termine la législature à 3 votes sur 7, C à 4 sur 7.
        // D, à 100 % avec son groupe en janvier, termine à 3 votes sur 4 : pas « fidèle ».
        await addScrutin(6, '2011-03-02', L1, { [C]: 'pour', [D]: 'contre' });
        for (const n of [7, 8, 9]) await addScrutin(n, `2011-03-0${n - 4}`, L1, { [C]: 'pour' });

        // Deux textes promulgués : A rapporteur au fond du premier, B pour avis du second.
        for (const [dossier, acteur, type] of [['1', A, 'rapporteur'], ['2', B, 'rapporteur pour avis']]) {
            await pool.query(
                `INSERT INTO dossier_parlementaire (uid, legislature, titre, row_hash, legislature_snapshot)
                 VALUES ($1, $2, 'it', $3, $2)`, [`IT_BADGE_DOS_${dossier}`, L1, h(`dos-${dossier}`)]);
            for (const [acte, code] of [['R', 'AN1-COM'], ['P', 'PROM-PUB']]) {
                await pool.query(
                    `INSERT INTO acte_legislatif (uid, dossier_uid, type_acte, code_acte, date_acte, row_hash, legislature_snapshot)
                     VALUES ($1, $2, 'it', $3, '2011-06-01', $4, $5)`,
                    [`IT_BADGE_AL_${acte}${dossier}`, `IT_BADGE_DOS_${dossier}`, code, h(`al-${acte}${dossier}`), L1]);
            }
            await pool.query(
                `INSERT INTO acte_rapporteur (acte_uid, acteur_uid, type_rapporteur, row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, $4, $5)`, [`IT_BADGE_AL_R${dossier}`, acteur, type, h(`ar-${dossier}`), L1]);
        }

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

    const badges = async (acteur: string) => {
        const { rows } = await pool.query(
            `SELECT badge, earned_on::text AS earned_on, legislature FROM agg_deputes_badges
             WHERE acteur_uid = $1 AND earned_on IS NOT NULL ORDER BY badge`,
            [acteur]);
        return Object.fromEntries(rows.map(r => [r.badge, [r.earned_on, r.legislature]]));
    };

    it('date chaque badge au premier moment où sa condition est remplie, sur toutes les législatures', async () => {
        expect(await badges(A)).toEqual({
            // En tête en janvier 2011 mais pas à la fin de la 93e : seule la 94e,
            // terminée en tête, donne le badge.
            pillar: ['2012-02-08', L2],
            // 3 votes sur 3 avec le groupe, évalué à la fin du mois.
            loyalist: ['2011-01-19', L1],
            // Deuxième vote contraire, en 94e législature.
            rebel: ['2012-02-08', L2],
            // Le seul scrutin serré, voté du côté du résultat.
            'decisive-vote': ['2011-01-12', L1],
            // Troisième amendement, cumulé sur les deux législatures.
            writer: ['2012-05-09', L2],
            // Deuxième législature : prise de fonction.
            veteran: ['2012-01-01', L2],
            // Au fond : compte. B, rapporteur pour avis, n'a rien (test suivant).
            rapporteur: ['2011-06-01', L1],
        });
    });

    it("donne l'avancement de chaque badge, obtenu ou non", async () => {
        const progress = async (acteur: string) => {
            const { rows } = await pool.query(
                `SELECT badge, current_value::float8 AS value FROM agg_deputes_badges WHERE acteur_uid = $1`, [acteur]);
            return Object.fromEntries(rows.map(r => [r.badge, r.value]));
        };

        // Compteurs : toutes les occurrences. Participation : seul classé de la dernière législature.
        expect(await progress(A)).toMatchObject({ rebel: 2, writer: 3, veteran: 2, pillar: 100 });
        // B : un amendement sur trois, une législature sur deux, et les deux tiers des votes avec le groupe en moins.
        expect(await progress(B)).toMatchObject({ rebel: 2, writer: 1, veteran: 1 });
    });

    it('compte les obtentions et garde l\'historique des taux', async () => {
        const { rows } = await pool.query(
            `SELECT badge, times_earned, history FROM agg_deputes_badges
             WHERE acteur_uid = $1 AND badge IN ('loyalist', 'writer') ORDER BY badge`, [A]);

        expect(rows).toEqual([
            { badge: 'loyalist', times_earned: 1, history: [{ legislature: L1, earnedOn: '2011-01-19', value: 100 }] },
            { badge: 'writer', times_earned: 1, history: null },
        ]);
    });

    it('juge un classement sur la place finale, pas sur une tête de passage', async () => {
        // B : deux votes contraires (rebel), mais ni participation de tête ni côté du résultat.
        expect(await badges(B)).toEqual({ rebel: ['2011-01-12', L1] });
        // C : absent en janvier, mais premier à la fin de la législature.
        // D : « fidèle » en cours de route seulement.
        expect(await badges(D)).not.toHaveProperty('loyalist');
        expect(await badges(C)).toEqual({ loyalist: ['2011-03-05', L1], pillar: ['2011-03-05', L1] });
    });
});
