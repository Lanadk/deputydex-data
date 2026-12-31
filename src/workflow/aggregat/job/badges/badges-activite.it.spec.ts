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

// Badges d'activité (parole, séances de nuit, dossiers) et badges de groupe restants,
// sur une législature fictive terminée (95, en 2013). Six groupes ; A siège dans le
// premier (ITQ0), B dans le second (ITQ1).
const LEG = 95;
const A = 'PA_IT_BQ_A';
const B = 'PA_IT_BQ_B';
const GROUPS = [0, 1, 2, 3, 4, 5].map(i => `PO_IT_BQ_${i}`);

const CHAIN: Array<[string, readonly string[]]> = [
    ['reunions', REUNIONS_VIEWS],
    ['debats', DEBATS_VIEWS],
    ['scrutins', SCRUTINS_VIEWS],
    ['presence', PRESENCE_VIEWS],
    ['badges', BADGES_VIEWS],
];
const ALL_VIEWS = CHAIN.flatMap(([, views]) => views);

describe("badges d'activité des députés et des groupes (integration)", () => {
    let pool: Pool;
    const h = (s: string) => `it-bq-${s}`;

    async function cleanUp() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${[...ALL_VIEWS].reverse().join(', ')} CASCADE`);
        await pool.query(`DELETE FROM debats_interventions_orateurs WHERE row_hash LIKE 'it-bq-%'`);
        await pool.query(`DELETE FROM debats_interventions WHERE row_hash LIKE 'it-bq-%'`);
        await pool.query(`DELETE FROM debats_comptes_rendus WHERE row_hash LIKE 'it-bq-%'`);
        for (const table of ['dossier_initiateur', 'acte_legislatif', 'dossier_parlementaire']) {
            await pool.query(`DELETE FROM ${table} WHERE row_hash LIKE 'it-bq-%'`);
        }
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_BQ%'`);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2)`, [A, B]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_BQ%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2)`, [A, B]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id LIKE 'PO_IT_BQ%'`);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id LIKE 'PO_IT_BQ%'`);
        await pool.query(`DELETE FROM ref_deputes_badges`);
        await pool.query(`DELETE FROM ref_groupes_badges`);
    }

    // Une séance de nuit (22 h) ; chaque orateur y prononce `paroles` paragraphes et `interruptions`.
    async function addSeance(n: number, day: string, speakers: Array<[string, number, number]>) {
        const cr = `CR_IT_BQ_${n}`;
        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, seance_uid, date_seance, legislature, row_hash, legislature_snapshot)
             VALUES ($1, $1, $2::timestamp AT TIME ZONE 'Europe/Paris', $3, $4, $3)`, [cr, `${day} 22:00`, LEG, h(cr)]);
        for (const [acteur, paroles, interruptions] of speakers) {
            for (let i = 0; i < paroles + interruptions; i++) {
                const id = `IT_BQ_${n}_${acteur}_${i}`;
                await pool.query(
                    `INSERT INTO debats_interventions (id, compte_rendu_uid, acteur_uid, code_grammaire, row_hash, legislature_snapshot)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [id, cr, acteur, i < paroles ? 'PAROLE_GENERIQUE' : 'INTERRUPTION_1_10', h(id), LEG]);
                await pool.query(
                    `INSERT INTO debats_interventions_orateurs (intervention_id, ordre, acteur_uid, row_hash, legislature_snapshot)
                     VALUES ($1, 0, $2, $3, $4)`, [id, acteur, h(`o-${id}`), LEG]);
            }
        }
    }

    // `against` : les groupes qui votent contre ; les autres votent pour.
    async function addScrutin(n: number, day: string, against: number[], total: [number, number]) {
        const uid = `VT_IT_BQ_${n}`;
        await pool.query(
            `INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, resultat_code, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, 'SPO', 'adopté', $3, $4, $4::int)`, [uid, day, h(uid), LEG]);
        await pool.query(
            `INSERT INTO scrutins_agregats (scrutin_uid, total_pour, total_contre, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5)`, [uid, total[0], total[1], h(`ag-${uid}`), LEG]);
        for (const [index, groupe] of GROUPS.entries()) {
            const contre = against.includes(index);
            await pool.query(
                `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, $4, $5, 0, $6, $3)`,
                [uid, groupe, LEG, contre ? 0 : 8, contre ? 8 : 0, h(`ga-${uid}-${index}`)]);
        }
    }

    // Un dossier ouvert le `day`, à l'initiative de `acteur`, promulgué ou non.
    async function addDossier(n: number, acteur: string, day: string, promulgated: boolean) {
        const uid = `IT_BQ_DOS_${n}`;
        await pool.query(
            `INSERT INTO dossier_parlementaire (uid, legislature, titre, row_hash, legislature_snapshot)
             VALUES ($1, $2, 'it', $3, $2)`, [uid, LEG, h(uid)]);
        await pool.query(
            `INSERT INTO dossier_initiateur (dossier_uid, acteur_uid, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4)`, [uid, acteur, h(`i-${uid}`), LEG]);
        const actes = promulgated ? [['D', 'AN1-DEPOT'], ['P', 'PROM-PUB']] : [['D', 'AN1-DEPOT']];
        for (const [acte, code] of actes) {
            await pool.query(
                `INSERT INTO acte_legislatif (uid, dossier_uid, type_acte, code_acte, date_acte, row_hash, legislature_snapshot)
                 VALUES ($1, $2, 'it', $3, $4, $5, $6)`,
                [`IT_BQ_AL_${acte}${n}`, uid, code, day, h(`al-${acte}${n}`), LEG]);
        }
    }

    beforeAll(async () => {
        pool = createTestPool();
        await cleanUp();

        const deputes: Array<[string, number, number, string]> = [
            ['contributor', 2, 0, 'count'], ['night-owl', 2, 0, 'count'],
            ['orator', 50, 1, 'top_percent'], ['heckler', 50, 1, 'top_percent'],
        ];
        for (const [index, [badge, threshold, minBase, unit]] of deputes.entries()) {
            await pool.query(
                `INSERT INTO ref_deputes_badges (badge, label, description, shape, threshold, unit, min_base, display_order)
                 VALUES ($1, $2, $3, 'etoile', $4, $5, $6, $7)`, [badge, badge, badge, threshold, unit, minBase, index]);
        }
        const groupes: Array<[string, number, number, string]> = [
            ['coalition-builder', 60, 2, 'percent'], ['majority-maker', 1, 5, 'count'],
            ['spokesperson', 1, 1, 'rank'], ['hecklers', 1, 1, 'rank'],
            ['lawmaker', 1, 0, 'count'], ['night-watch', 2, 0, 'count'],
        ];
        for (const [index, [badge, threshold, minBase, unit]] of groupes.entries()) {
            await pool.query(
                `INSERT INTO ref_groupes_badges (badge, label, description, shape, threshold, unit, min_base, display_order)
                 VALUES ($1, $2, $3, 'etoile', $4, $5, $6, $7)`, [badge, badge, badge, threshold, unit, minBase, index]);
        }

        for (const [index, groupe] of GROUPS.entries()) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`,
                [groupe, h(groupe), LEG]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code) VALUES ($1, $2, $3)`,
                [groupe, LEG, `ITQ${index}`]);
        }
        for (const [index, acteur] of [A, B].entries()) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [acteur, h(acteur), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [acteur, h(`d-${acteur}`), LEG]);
            await pool.query(
                `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                      preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                      row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, 'ASSEMBLEE', '2013-01-01', '2013-12-31', '2013-01-01', 0, 0, 'Membre', 'Membre', 'Membre',
                         'PO_IT_BQ_AN', $4, $3)`, [`PM_IT_BQ_${index}`, acteur, LEG, h(`m-${acteur}`)]);
            await pool.query(
                `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, '2013-01-01', '2013-12-31', $4, $3)`, [acteur, GROUPS[index], LEG, h(`ag-${acteur}`)]);
        }

        // A parle plus que B ; B interrompt plus que A. A vient à deux nuits, B à une.
        await addSeance(1, '2013-01-10', [[A, 3, 0], [B, 1, 2]]);
        await addSeance(2, '2013-01-11', [[A, 2, 0]]);

        // Six groupes d'accord ; puis le sixième vote contre (cinq d'accord seulement) ; puis d'accord.
        // Seul le troisième scrutin est serré.
        await addScrutin(1, '2013-01-10', [], [300, 10]);
        await addScrutin(2, '2013-01-11', [5], [300, 10]);
        await addScrutin(3, '2013-01-12', [], [52, 50]);

        await addDossier(1, A, '2013-02-01', true);
        await addDossier(2, A, '2013-03-01', false);
        await addDossier(3, B, '2013-04-01', false);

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

    it('Rouage, Noctambule, Tribun, Interpellateur', async () => {
        const badges = async (acteur: string) => {
            const { rows } = await pool.query(
                `SELECT badge, earned_on::text AS earned_on FROM agg_deputes_badges
                 WHERE acteur_uid = $1 AND earned_on IS NOT NULL ORDER BY badge`, [acteur]);
            return Object.fromEntries(rows.map(r => [r.badge, r.earned_on]));
        };
        // Classements datés du dernier jour d'activité de la législature (scrutin du 12 janvier).
        expect(await badges(A)).toEqual({ contributor: '2013-03-01', 'night-owl': '2013-01-11', orator: '2013-01-12' });
        expect(await badges(B)).toEqual({ heckler: '2013-01-12' });
    });

    it('badges de groupe : coalitions, majorité, parole, interruptions, lois, nuits', async () => {
        const { rows } = await pool.query(
            `SELECT groupe_code, badge, current_value::float8 AS value FROM agg_groupes_badges
             WHERE groupe_code IN ('ITQ0', 'ITQ1') AND earned_on IS NOT NULL ORDER BY groupe_code, badge`);
        expect(rows.map(r => [r.groupe_code, r.badge, r.value])).toEqual([
            // « Au moins cinq autres groupes » : le 2e scrutin ne compte pas, 2 sur 3.
            ['ITQ0', 'coalition-builder', 66.6],
            ['ITQ0', 'lawmaker', 1],
            ['ITQ0', 'majority-maker', 1],
            ['ITQ0', 'night-watch', 2],
            ['ITQ0', 'spokesperson', 1],
            ['ITQ1', 'coalition-builder', 66.6],
            ['ITQ1', 'hecklers', 1],
            ['ITQ1', 'majority-maker', 1],
        ]);
    });
});
