import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// Parité et âges : agg_groupes_stats_parite, _age, _tranche_age, agg_deputes_stats_age
// et agg_acteurs_stats_age. Législatures fictives : 92 terminée en 2001, 93 courante,
// 90 absente de param_legislatures (comme la « législature 0 » des mandats).
//
// L'âge est calculé à la date de référence (fin de la législature terminée,
// aujourd'hui sinon) : chaque naissance est posée N ans et 6 mois avant celle de
// sa législature. L'âge attendu est N, et le test ne vieillit pas.
const SANS_PARAM = 90;
const ANCIENNE = 92;
const COURANTE = 93;
const GA = 'PO_IT_DEMO_A';
const GC = 'PO_IT_DEMO_C';
const id = (n: string) => `PA_IT_DEMO_${n}`;
const VUES: [string, string][] = [
    ['groups', 'agg_groupes_stats_parite'],
    ['groups', 'agg_groupes_stats_age'],
    ['groups', 'agg_groupes_stats_tranche_age'],
    ['deputes', 'agg_deputes_stats_age'],
    ['acteurs', 'agg_acteurs_stats_age'],
];

// [suffixe, civilité, âge (null : naissance inconnue), a quitté avant la fin]
const ANCIENS: [string, string, number | null, boolean][] = [
    ['1', 'M.', 25, false],
    ['2', 'Mme', 30, false],
    ['3', 'Mme', 47, false],
    ['4', 'M.', 72, false],
    ['5', 'Mme', null, false],
    ['6', 'M.', 58, true],
    ['8', 'M.', 55, false],
    ['9', 'M.', 65, false],
    ['10', 'M.', 39, false],
];
const COURANTS: [string, string, number, boolean][] = [
    ['C1', 'M.', 40, false],
    ['C2', 'Mme', 50, true],
];
const TOUS = [...ANCIENS, ...COURANTS].map(([n]) => id(n));

describe('parité et âges (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-demo-${s}`;
    let aujourdHui: string;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${VUES.map(([, v]) => v).join(', ')} CASCADE`);
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid = ANY($1)`, [TOUS]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2)`, [GA, GC]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2)`, [GA, GC]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_DEMO%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid = ANY($1)`, [TOUS]);
        await pool.query(`DELETE FROM param_current_legislatures WHERE number = $1`, [COURANTE]);
        await pool.query(`DELETE FROM param_legislatures WHERE number IN ($1, $2)`, [ANCIENNE, COURANTE]);
    }

    const acteur = (uid: string, civilite: string, age: number | null, leg: number, reference: string) =>
        pool.query(
            `INSERT INTO acteurs (uid, civilite, date_naissance, row_hash, legislature_snapshot)
             VALUES ($1, $2, ($6::date - make_interval(years => $3::int, months => 6))::date, $4, $5)`,
            [uid, civilite, age, h(uid), leg, reference]);

    const mandat = (suffixe: string, acteurUid: string, leg: number, type: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_DEMO_AN', $7, $3)`,
            [`PM_IT_DEMO_${suffixe}`, acteurUid, leg, type, debut, fin, h(suffixe)]);

    const membre = (acteurUid: string, groupe: string, leg: number, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, legislature_snapshot, row_hash)
             VALUES ($1, $2, $3, $4, $5, $3, $6)`,
            [acteurUid, groupe, leg, debut, fin, h(`${acteurUid}-${debut}`)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        aujourdHui = (await pool.query(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS d`)).rows[0].d;

        await pool.query(
            `INSERT INTO param_legislatures (number, start_date, end_date) VALUES ($1, '2001-01-01', '2001-12-31'), ($2, '2002-01-01', NULL)`,
            [ANCIENNE, COURANTE]);
        await pool.query(
            `INSERT INTO param_current_legislatures (legislature_id, number)
             SELECT id, number FROM param_legislatures WHERE number = $1`, [COURANTE]);

        for (const [g, code, leg] of [[GA, 'DA', ANCIENNE], [GC, 'DC', COURANTE]] as const) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [g, h(g), leg]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [g, leg, code]);
        }

        // [législature, groupe, membres, date de référence, début, départ anticipé]
        for (const [leg, groupe, liste, reference, debut, depart] of [
            [ANCIENNE, GA, ANCIENS, '2001-12-31', '2001-01-01', '2001-06-30'],
            [COURANTE, GC, COURANTS, aujourdHui, '2002-01-01', '2002-06-30'],
        ] as const) {
            for (const [n, civilite, age, parti] of liste) {
                await acteur(id(n), civilite, age, leg, reference);
                const fin = parti ? depart : null;
                await mandat(n, id(n), leg, 'ASSEMBLEE', debut, fin);
                await membre(id(n), groupe, leg, debut, fin);
            }
        }
        await mandat('C1_PARTI', id('C1'), SANS_PARAM, 'PARPOL', '2002-01-01', null);
        // PA_1 : deux appartenances et deux mandats couvrant la fin, compté une fois ;
        // un mandat en commission, type d'organe distinct.
        await membre(id('1'), GA, ANCIENNE, '2001-03-01', null);
        await mandat('1_BIS', id('1'), ANCIENNE, 'ASSEMBLEE', '2001-03-01', null);
        await mandat('1_COM', id('1'), ANCIENNE, 'COMPER', '2001-03-01', null);

        for (const [domaine, vue] of VUES) await runSqlFile(pool, path.join(aggregationScriptsDir(domaine), `${vue}.sql`));
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('parité : membres à la date de référence, naissance inconnue comprise', async () => {
        const { rows } = await pool.query(
            `SELECT groupe_code, legislature, nb_hommes::int, nb_femmes::int, nb_total::int, pct_hommes::float, pct_femmes::float
             FROM agg_groupes_stats_parite WHERE legislature IN ($1, $2) ORDER BY legislature`, [ANCIENNE, COURANTE]);
        expect(rows).toEqual([
            // 92 : M. = 1, 4, 8, 9, 10 ; Mme = 2, 3, 5 ; PA_6 parti avant la fin.
            { groupe_code: 'DA', legislature: ANCIENNE, nb_hommes: 5, nb_femmes: 3, nb_total: 8, pct_hommes: 62.5, pct_femmes: 37.5 },
            // 93 : C2 a quitté le groupe.
            { groupe_code: 'DC', legislature: COURANTE, nb_hommes: 1, nb_femmes: 0, nb_total: 1, pct_hommes: 100, pct_femmes: 0 },
        ]);
    });

    it('âge moyen du groupe, naissance inconnue exclue', async () => {
        const { rows } = await pool.query(
            `SELECT groupe_code, average_age::float FROM agg_groupes_stats_age
             WHERE legislature IN ($1, $2) ORDER BY legislature`, [ANCIENNE, COURANTE]);
        expect(rows).toEqual([
            // (25 + 30 + 39 + 47 + 55 + 65 + 72) / 7 = 47,57
            { groupe_code: 'DA', average_age: 47.6 },
            { groupe_code: 'DC', average_age: 40 },
        ]);
    });

    it('tranches d\'âge du groupe : bornes, effectif et pourcentage', async () => {
        const { rows } = await pool.query(
            `SELECT groupe_code, tranche_age, nb_acteurs::int, total_groupe::int, pourcentage::float
             FROM agg_groupes_stats_tranche_age WHERE legislature IN ($1, $2)
             ORDER BY legislature, tranche_age COLLATE "C"`, [ANCIENNE, COURANTE]);
        const da = (tranche_age: string, nb_acteurs: number, pourcentage: number) =>
            ({ groupe_code: 'DA', tranche_age, nb_acteurs, total_groupe: 7, pourcentage });
        expect(rows).toEqual([
            da('30-39', 2, 28.57),
            da('40-49', 1, 14.29),
            da('50-59', 1, 14.29),
            da('60-69', 1, 14.29),
            da('70+', 1, 14.29),
            da('<30', 1, 14.29),
            { groupe_code: 'DC', tranche_age: '40-49', nb_acteurs: 1, total_groupe: 1, pourcentage: 100 },
        ]);
    });

    it('âge des députés : une ligne par député ; législature terminée, les partis comptent', async () => {
        const { rows } = await pool.query(
            `SELECT depute_uid, legislature, age FROM agg_deputes_stats_age
             WHERE legislature IN ($1, $2) ORDER BY legislature, age`, [ANCIENNE, COURANTE]);
        const ligne = (n: string, age: number, legislature = ANCIENNE) => ({ depute_uid: id(n), legislature, age });
        expect(rows).toEqual([
            ligne('1', 25), ligne('2', 30), ligne('10', 39), ligne('3', 47),
            ligne('8', 55), ligne('6', 58), ligne('9', 65), ligne('4', 72),
            // Législature courante : C2, parti, n'y est plus.
            ligne('C1', 40, COURANTE),
        ]);
    });

    it('âge des acteurs : tranches par législature et type d\'organe', async () => {
        const { rows } = await pool.query(
            `SELECT legislature, type_organe, tranche_age, nb_acteurs::int, total_legislature::int, pourcentage::float
             FROM agg_acteurs_stats_age WHERE legislature IN ($1, $2, $3)
             ORDER BY legislature, type_organe, tranche_age COLLATE "C"`, [SANS_PARAM, ANCIENNE, COURANTE]);
        const ligne = (type_organe: string, tranche_age: string, nb_acteurs: number, total_legislature: number,
                       pourcentage: number, legislature = ANCIENNE) =>
            ({ legislature, type_organe, tranche_age, nb_acteurs, total_legislature, pourcentage });
        expect(rows).toEqual([
            // Sans date de fin connue : âge à aujourd'hui.
            ligne('PARPOL', '40-49', 1, 1, 100, SANS_PARAM),
            ligne('ASSEMBLEE', '30-39', 2, 8, 25),
            ligne('ASSEMBLEE', '40-49', 1, 8, 12.5),
            ligne('ASSEMBLEE', '50-59', 2, 8, 25),
            ligne('ASSEMBLEE', '60-69', 1, 8, 12.5),
            ligne('ASSEMBLEE', '70+', 1, 8, 12.5),
            ligne('ASSEMBLEE', '<30', 1, 8, 12.5),
            ligne('COMPER', '<30', 1, 1, 100),
            // Législature courante : mandats en cours seulement.
            ligne('ASSEMBLEE', '40-49', 1, 1, 100, COURANTE),
        ]);
    });
});
