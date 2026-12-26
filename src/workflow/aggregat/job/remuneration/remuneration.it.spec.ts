import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';
import { VIEWS } from './aggregation-oneshot';

// Rémunération estimée : barème (ref_indemnites_parlementaires), indemnité
// spéciale d'une fonction du Bureau, retenue de l'art. 159 sur les scrutins
// solennels (SPS, motions de censure exclues), groupe du jour. Législature
// fictive 95, en janvier-février 2025 (barème du 1er janvier 2024 : base
// 5 931,95 + résidence 177,96 + fonction 1 527,48 = 7 637,39 €).
const LEG = 95;
const G = 'PO_IT_RM_G';
const BUREAU = 'PO_IT_RM_BUR';
const APUREMENT = 'PO_IT_RM_COMP';
const D1 = 'PA_IT_RM_1';
const D2 = 'PA_IT_RM_2';
const D3 = 'PA_IT_RM_3';
// D4 : en mandat dans la session en cours (dates relatives à aujourd'hui).
const D4 = 'PA_IT_RM_4';
const DEPUTES = [D1, D2, D3, D4];
const REFERENTIEL = path.resolve(__dirname, '../../../../sql/scripts/institutions/referentials/ref_indemnites_parlementaires.sql');

describe('domaine remuneration (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-rm-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS mv_deputes_scrutins_solennels_sessions CASCADE`);
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS mv_deputes_remuneration_jour CASCADE`);
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS mv_deputes_scrutins_sessions CASCADE`);
        await pool.query(`DELETE FROM votes_deputes WHERE scrutin_uid LIKE 'VT_IT_RM%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_RM%'`);
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid = ANY($1)`, [DEPUTES]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id = $1`, [G]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id = $1`, [G]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_RM%'`);
        await pool.query(`DELETE FROM organes WHERE uid = ANY($1)`, [[BUREAU, APUREMENT]]);
        await pool.query(`DELETE FROM deputes WHERE id = ANY($1)`, [DEPUTES]);
        await pool.query(`DELETE FROM acteurs WHERE uid = ANY($1)`, [DEPUTES]);
    }

    const mandat = (uid: string, acteur: string, typeOrgane: string, qualite: string, organe: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $5, 0, 0, $7, $7, $7, $8, $9, $3)`,
            [uid, acteur, LEG, typeOrgane, debut, fin, qualite, organe, h(uid)]);

    const scrutin = (uid: string, date: string, type: string) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

    const vote = (scrutinUid: string, acteur: string, position: string) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, groupe_id, groupe_legislature, position, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $4)`,
            [scrutinUid, acteur, G, LEG, position, h(`${scrutinUid}-${acteur}`)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();
        await runSqlFile(pool, REFERENTIEL);

        await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [G, h(G), LEG]);
        await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, 'GRM', 'Groupe RM')`, [G, LEG]);
        await pool.query(`INSERT INTO organes (uid, code_type, libelle_abrev, row_hash, legislature_snapshot) VALUES ($1, 'BUREAU', 'BURAN', $2, $3)`,
            [BUREAU, h(BUREAU), LEG]);
        await pool.query(`INSERT INTO organes (uid, code_type, libelle_abrev, row_hash, legislature_snapshot) VALUES ($1, 'COMNL', 'COMP', $2, $3)`,
            [APUREMENT, h(APUREMENT), LEG]);
        for (const d of DEPUTES) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(`d-${d}`), LEG]);
            await pool.query(
                `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, legislature_snapshot, row_hash)
                 VALUES ($1, $2, $3, '2025-01-01', NULL, $3, $4)`, [d, G, LEG, h(`ag-${d}`)]);
        }
        // D1 et D3 : janvier-février 2025 ; D1 questeur en février. D2 : à partir du 16 janvier.
        await mandat('PM_IT_RM_1', D1, 'ASSEMBLEE', 'membre', 'PO_IT_RM_AN', '2025-01-01', '2025-02-28');
        await mandat('PM_IT_RM_2', D2, 'ASSEMBLEE', 'membre', 'PO_IT_RM_AN', '2025-01-16', '2025-02-28');
        await mandat('PM_IT_RM_3', D3, 'ASSEMBLEE', 'membre', 'PO_IT_RM_AN', '2025-01-01', '2025-02-28');
        await mandat('PM_IT_RM_Q', D1, 'BUREAU', 'Questeur', BUREAU, '2025-02-01', '2025-02-28');
        // D3 : président de la commission d'apurement des comptes en janvier (fiche n° 7 : 931,76 €).
        await mandat('PM_IT_RM_A', D3, 'COMNL', 'Président', APUREMENT, '2025-01-01', '2025-01-31');

        // Trois scrutins solennels et une motion de censure (session 2024-2025).
        await scrutin('VT_IT_RM_1', '2025-01-20', 'SPS');
        await scrutin('VT_IT_RM_2', '2025-02-05', 'SPS');
        await scrutin('VT_IT_RM_3', '2025-02-10', 'SPS');
        await scrutin('VT_IT_RM_M', '2025-02-12', 'MOC');
        // D1 : les trois. D2 : un sur trois (< 1/2 : retenue de 2/3). D3 : deux sur trois (= 2/3 : pas de retenue).
        for (const s of ['VT_IT_RM_1', 'VT_IT_RM_2', 'VT_IT_RM_3']) await vote(s, D1, 'pour');
        await vote('VT_IT_RM_1', D2, 'contre');
        await vote('VT_IT_RM_1', D3, 'pour');
        await vote('VT_IT_RM_2', D3, 'abstention');
        // Motion de censure : seul D1 vote « pour » ; ne compte pas.
        await vote('VT_IT_RM_M', D1, 'pour');
        // Trois scrutins ordinaires, comptés par la seule simulation (tous les scrutins : 6).
        // D1 : 3 votes sur 6 (< 2/3 : 1/3). D2 : les trois ordinaires, 4 sur 6 (= 2/3 : rien).
        // D3 : 2 sur 6 (< 1/2 : 2/3).
        await scrutin('VT_IT_RM_O1', '2025-01-21', 'SPO');
        await scrutin('VT_IT_RM_O2', '2025-02-06', 'SPO');
        await scrutin('VT_IT_RM_O3', '2025-02-11', 'SPO');
        for (const s of ['VT_IT_RM_O1', 'VT_IT_RM_O2', 'VT_IT_RM_O3']) await vote(s, D2, 'pour');

        // D4 : depuis le début de la session en cours, n'a pas voté l'unique scrutin
        // solennel (aujourd'hui) : palier provisoire de 2/3, rien de déduit.
        const { rows: [auj] } = await pool.query(
            `SELECT CURRENT_DATE::text AS jour,
                    make_date(CASE WHEN EXTRACT(MONTH FROM CURRENT_DATE) >= 10 THEN EXTRACT(YEAR FROM CURRENT_DATE)::int
                                   ELSE EXTRACT(YEAR FROM CURRENT_DATE)::int - 1 END, 10, 1)::text AS session_debut`);
        await mandat('PM_IT_RM_4', D4, 'ASSEMBLEE', 'membre', 'PO_IT_RM_AN', auj.session_debut, null);
        await scrutin('VT_IT_RM_C', auj.jour, 'SPS');

        for (const vue of VIEWS) await runSqlFile(pool, path.join(aggregationScriptsDir('remuneration'), `${vue}.sql`));
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    const session = async (depute: string) =>
        (await pool.query(
            `SELECT scrutins_solennels, participations, taux_participation::float, fraction_retenue::float
             FROM mv_deputes_scrutins_solennels_sessions WHERE depute_uid = $1 AND legislature = $2`, [depute, LEG])).rows;

    const mois = async (depute: string, m: string) =>
        (await pool.query(
            `SELECT jours_mandat, indemnite_fonction::float, indemnites_speciales::float, retenue_scrutins::float, brut::float
             FROM agg_deputes_remuneration_mensuelle WHERE depute_uid = $1 AND legislature = $2 AND mois = $3`, [depute, LEG, m])).rows[0];

    it('palier de retenue sur les seuls scrutins solennels (motion de censure exclue)', async () => {
        expect(await session(D1)).toEqual([{ scrutins_solennels: 3, participations: 3, taux_participation: 100, fraction_retenue: 0 }]);
        expect(await session(D2)).toEqual([{ scrutins_solennels: 3, participations: 1, taux_participation: 33.3, fraction_retenue: expect.closeTo(2 / 3, 6) }]);
        // Exactement 2/3 : pas de retenue (il faut moins des deux tiers).
        expect(await session(D3)).toEqual([{ scrutins_solennels: 3, participations: 2, taux_participation: 66.7, fraction_retenue: 0 }]);
    });

    it('mois complet : barème, indemnité spéciale de questeur', async () => {
        expect(await mois(D1, '2025-01-01')).toEqual({ jours_mandat: 31, indemnite_fonction: 1527.48, indemnites_speciales: 0, retenue_scrutins: 0, brut: 7637.39 });
        expect(await mois(D1, '2025-02-01')).toEqual({ jours_mandat: 28, indemnite_fonction: 1527.48, indemnites_speciales: 5300.36, retenue_scrutins: 0, brut: 12937.75 });
    });

    it('session en cours : palier provisoire, retenue déduite seulement en fin de session', async () => {
        expect(await session(D4)).toEqual([{ scrutins_solennels: 1, participations: 0, taux_participation: 0, fraction_retenue: expect.closeTo(2 / 3, 6) }]);
        const { rows: [s] } = await pool.query(
            `SELECT session_en_cours, fraction_retenue::float, retenue_scrutins::float FROM agg_deputes_remuneration_sessions
             WHERE depute_uid = $1 AND legislature = $2`, [D4, LEG]);
        expect(s).toEqual({ session_en_cours: true, fraction_retenue: expect.closeTo(2 / 3, 6), retenue_scrutins: 0 });
        const { rows: [d] } = await pool.query(
            `SELECT retenues_total::float, retenue_mensuelle::float, sessions_avec_retenue FROM agg_deputes_remuneration
             WHERE depute_uid = $1 AND legislature = $2`, [D4, LEG]);
        expect(d).toEqual({ retenues_total: 0, retenue_mensuelle: 0, sessions_avec_retenue: 0 });
    });

    it('président de la commission d\'apurement des comptes : indemnité spéciale d\'un président de commission', async () => {
        expect(await mois(D3, '2025-01-01')).toEqual({ jours_mandat: 31, indemnite_fonction: 1527.48, indemnites_speciales: 931.76, retenue_scrutins: 0, brut: 8569.15 });
        expect((await mois(D3, '2025-02-01')).indemnites_speciales).toBe(0);
    });

    it('retenue de deux tiers de l\'indemnité de fonction ; mois partiel proratisé', async () => {
        expect(await mois(D2, '2025-02-01')).toEqual({ jours_mandat: 28, indemnite_fonction: 1527.48, indemnites_speciales: 0, retenue_scrutins: 1018.32, brut: 6619.07 });
        const janvier = await mois(D2, '2025-01-01');
        expect(janvier.jours_mandat).toBe(16);
        expect(janvier.brut).toBeCloseTo(6619.07 * 16 / 31, 0);
    });

    it('synthèse député : cumul, moyenne mensuelle, montant au dernier jour, fonctions', async () => {
        const { rows: [d1] } = await pool.query(
            `SELECT mois_mandat::float, brut_total::float, brut_mensuel_moyen::float, brut_mensuel::float, fonctions_actuelles, fonctions_exercees, en_mandat
             FROM agg_deputes_remuneration WHERE depute_uid = $1 AND legislature = $2`, [D1, LEG]);
        expect(d1).toEqual({
            mois_mandat: 2, brut_total: 20575.14, brut_mensuel_moyen: 10287.57, brut_mensuel: 12937.75,
            fonctions_actuelles: ['questeur'], fonctions_exercees: ['questeur'], en_mandat: false,
        });
    });

    it('répartition autour du seuil : sessions de moins de 10 votes solennels écartées', async () => {
        const { rows } = await pool.query(`SELECT ecart FROM agg_assemblee_remuneration_seuil WHERE legislature = $1`, [LEG]);
        expect(rows).toEqual([]);
    });

    it('simulation sur tous les scrutins publics : palier et montant, à côté du réel', async () => {
        const { rows } = await pool.query(
            `SELECT depute_uid, votes, participations, fraction_retenue::float AS reel, fraction_retenue_simulee::float AS simule,
                    retenue_simulee::float, perimetre_seuil
             FROM agg_deputes_remuneration_simulation WHERE legislature = $1 ORDER BY depute_uid`, [LEG]);
        const fonction = 1527.48 * 2;
        expect(rows).toEqual([
            { depute_uid: D1, votes: 6, participations: 3, reel: 0, simule: expect.closeTo(1 / 3, 6), retenue_simulee: expect.closeTo(fonction / 3, 0), perimetre_seuil: false },
            { depute_uid: D2, votes: 6, participations: 4, reel: expect.closeTo(2 / 3, 6), simule: 0, retenue_simulee: 0, perimetre_seuil: false },
            { depute_uid: D3, votes: 6, participations: 2, reel: 0, simule: expect.closeTo(2 / 3, 6), retenue_simulee: expect.closeTo(fonction * 2 / 3, 0), perimetre_seuil: false },
            // Session en cours : paliers provisoires, montant simulé nul comme le réel.
            { depute_uid: D4, votes: 1, participations: 0, reel: expect.closeTo(2 / 3, 6), simule: expect.closeTo(2 / 3, 6), retenue_simulee: 0, perimetre_seuil: false },
        ]);
    });

    it('synthèse de la simulation : députés concernés et montants ; sessions de moins de 10 votes solennels hors des cas', async () => {
        const { rows: [a] } = await pool.query(
            `SELECT nb_cas, nb_deputes_avec_retenue, nb_deputes_avec_retenue_simulee, retenues_simulees_total::float
             FROM agg_assemblee_remuneration_simulation WHERE legislature = $1`, [LEG]);
        expect(a).toEqual({ nb_cas: 0, nb_deputes_avec_retenue: 1, nb_deputes_avec_retenue_simulee: 2, retenues_simulees_total: expect.closeTo(1527.48 * 2, 0) });
    });

    it('groupe : députés passés par le groupe, dont un avec retenue', async () => {
        const { rows: [g] } = await pool.query(
            `SELECT code, nb_deputes, nb_deputes_avec_retenue FROM agg_groupes_remuneration WHERE groupe_id = $1 AND legislature = $2`, [G, LEG]);
        // D4 (palier provisoire, rien de déduit) ne compte pas parmi les députés avec retenue.
        expect(g).toEqual({ code: 'GRM', nb_deputes: 4, nb_deputes_avec_retenue: 1 });
    });
});
