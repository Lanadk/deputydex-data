import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';
import { VIEWS as REUNIONS_VIEWS } from '../reunions/aggregation-oneshot';
import { VIEWS as DEBATS_VIEWS } from '../debats/aggregation-oneshot';
import { VIEWS as SCRUTINS_VIEWS } from '../scrutins/aggregation-oneshot';
import { VIEWS as PRESENCE_VIEWS } from './aggregation-oneshot';

// Chaîne complète de la présence (briques reunions / scrutins / debats → présence)
// sur un mini jeu de données : législature fictive 99, en 2001, pour ne croiser
// aucune autre donnée de la base de test.
const LEG = 99;
// Législature fictive précédente (98) : un seul député, C, en décembre 2000 — pour
// tester les lignes « toutes législatures » (legislature IS NULL) des vues de
// l'Assemblée : l'année parlementaire 2000-2001 est à cheval sur 98 et 99.
const LEG_PRECEDENTE = 98;
// Législature fictive 97, en 1999 : un seul député, D, nommé au Gouvernement en
// cours de mandat — à part pour ne rien changer aux totaux des législatures 98 / 99.
const LEG_MINISTRE = 97;
// Législature fictive 96, en 1998 : un seul député, E, et des motions de censure
// (règle 11) — à part, comme D.
const LEG_CENSURE = 96;
// Législature fictive 95, en 1997 : un seul député, F, ministre trois jours puis de
// retour sur son siège, et non-votant statutaire (président de séance) à un scrutin.
const LEG_RETOUR = 95;
const A = 'PA_IT_PRES_A';
const B = 'PA_IT_PRES_B';
const C = 'PA_IT_PRES_C';
const D = 'PA_IT_PRES_D';
const E = 'PA_IT_PRES_E';
const F = 'PA_IT_PRES_F';
const G1 = 'PO_IT_PRES_G1';
const G2 = 'PO_IT_PRES_G2';
const COM = 'PO_IT_PRES_COM';

const CHAINE: Array<[string, readonly string[]]> = [
    ['reunions', REUNIONS_VIEWS],
    ['debats', DEBATS_VIEWS],
    ['scrutins', SCRUTINS_VIEWS],
    ['presence', PRESENCE_VIEWS],
];
const TOUTES_LES_VUES = CHAINE.flatMap(([, views]) => views);

describe('présence : briques par source → mv_deputes_presence_jour → taux (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-pres-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${[...TOUTES_LES_VUES].reverse().join(', ')} CASCADE`);
        await pool.query(`DELETE FROM debats_comptes_rendus WHERE uid LIKE 'CR_IT_PRES%'`);
        await pool.query(`DELETE FROM reunions WHERE uid LIKE 'RU_IT_PRES%'`);
        await pool.query(`DELETE FROM votes_deputes WHERE scrutin_uid LIKE 'VT_IT_PRES%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_PRES%'`);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2, $3, $4, $5, $6)`, [A, B, C, D, E, F]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_PRES%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2, $3, $4, $5, $6)`, [A, B, C, D, E, F]);
    }

    const mandat = (uid: string, acteur: string, type: string, organe: string, debut: string, fin: string | null, leg = LEG) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $5, 0, 0, 'Membre', 'Membre', 'Membre', $7, $8, $3)`,
            [uid, acteur, leg, type, debut, fin, organe, h(uid)]);

    const reunion = (uid: string, type: string, etat: string, debut: string, organe: string | null, dateSeance: string | null) =>
        pool.query(
            `INSERT INTO reunions (uid, type_reunion, organe_uid, etat, date_debut, date_seance, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, $3, $4, $5::timestamp AT TIME ZONE 'Europe/Paris', $6, $7, $8, $8::int)`,
            [uid, type, organe, etat, debut, dateSeance, h(uid), LEG]);

    const participant = (reunionUid: string, acteur: string, presence: string) =>
        pool.query(
            `INSERT INTO reunions_participants (reunion_uid, acteur_uid, presence, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5)`, [reunionUid, acteur, presence, h(`${reunionUid}-${acteur}`), LEG]);

    const scrutin = (uid: string, date: string, leg = LEG, type: string | null = null) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), leg]);

    const vote = (scrutinUid: string, acteur: string, delegation: boolean, leg = LEG) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, position, par_delegation, row_hash, legislature_snapshot)
             VALUES ($1, $2, 'pour', $3, $4, $5)`, [scrutinUid, acteur, delegation || null, h(`${scrutinUid}-${acteur}`), leg]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const a of [A, B]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(a), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(`d-${a}`), LEG]);
        }
        // A : député dès le 1er janvier, groupe G1 puis G2 à partir du 16, membre de la commission.
        await mandat('PM_IT_PRES_A_AN', A, 'ASSEMBLEE', 'PO_IT_PRES_AN', '2001-01-01', null);
        await mandat('PM_IT_PRES_A_G1', A, 'GP', G1, '2001-01-01', '2001-01-15');
        await mandat('PM_IT_PRES_A_G2', A, 'GP', G2, '2001-01-16', null);
        await mandat('PM_IT_PRES_A_COM', A, 'COMPER', COM, '2001-01-01', null);
        // B : député à partir du 10 (arrivé en cours de législature), groupe G1, pas membre de la commission.
        await mandat('PM_IT_PRES_B_AN', B, 'ASSEMBLEE', 'PO_IT_PRES_AN', '2001-01-10', null);
        await mandat('PM_IT_PRES_B_G1', B, 'GP', G1, '2001-01-10', null);

        // Agenda : séances le 7 (scrutin), le 8 (sans scrutin, compte rendu), le 20 (scrutin) ; une supprimée ;
        // une « Confirmé » le 15 jamais tenue (ni compte rendu ni scrutin, comme une séance annulée) ; une à venir.
        // Le calendrier des séances vient des comptes rendus et des scrutins, pas de l'agenda : le 15 n'apparaît pas.
        await reunion('RU_IT_PRES_S07', 'seance', 'Confirmé', '2001-01-07 15:00', 'PO_IT_PRES_AN', '2001-01-07');
        await reunion('RU_IT_PRES_S08', 'seance', 'Confirmé', '2001-01-08 15:00', 'PO_IT_PRES_AN', '2001-01-08');
        await reunion('RU_IT_PRES_S09', 'seance', 'Supprimé', '2001-01-09 15:00', 'PO_IT_PRES_AN', '2001-01-09');
        await reunion('RU_IT_PRES_S15', 'seance', 'Confirmé', '2001-01-15 15:00', 'PO_IT_PRES_AN', '2001-01-15');
        await reunion('RU_IT_PRES_S20', 'seance', 'Confirmé', '2001-01-20 15:00', 'PO_IT_PRES_AN', '2001-01-20');
        await reunion('RU_IT_PRES_S_FUTUR', 'seance', 'Confirmé', '2099-01-01 15:00', 'PO_IT_PRES_AN', '2099-01-01');
        // Commission le 21 : A (membre) présent, B (non membre) présent. Réunion à venir pré-remplie : A absent.
        await reunion('RU_IT_PRES_C21', 'commission', 'Confirmé', '2001-01-21 10:00', COM, null);
        await participant('RU_IT_PRES_C21', A, 'présent');
        await participant('RU_IT_PRES_C21', B, 'présent');
        // La même réunion publiée deux fois (même organe, même heure, autre uid) : comptée une fois.
        await reunion('RU_IT_PRES_C21_BIS', 'commission', 'Confirmé', '2001-01-21 10:00', COM, null);
        await participant('RU_IT_PRES_C21_BIS', A, 'présent');
        await participant('RU_IT_PRES_C21_BIS', B, 'présent');
        await reunion('RU_IT_PRES_C_FUTUR', 'commission', 'Confirmé', '2099-02-01 10:00', COM, null);
        await participant('RU_IT_PRES_C_FUTUR', A, 'absent');

        // Scrutins le 7 et le 20 : A vote le 7, le 20 seulement par délégation ; B vote le 20.
        await scrutin('VT_IT_PRES_1', '2001-01-07');
        await scrutin('VT_IT_PRES_2', '2001-01-20');
        await vote('VT_IT_PRES_1', A, false);
        await vote('VT_IT_PRES_2', A, true);
        await vote('VT_IT_PRES_2', B, false);

        // Débat du 8 (sans scrutin) : A prend la parole.
        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, seance_uid, date_seance, row_hash, legislature_snapshot, legislature)
             VALUES ('CR_IT_PRES_08', 'RU_IT_PRES_S08', '2001-01-08 15:00'::timestamp AT TIME ZONE 'Europe/Paris', $1, $2, $2::int)`, [h('cr08'), LEG]);
        await pool.query(
            `INSERT INTO debats_interventions (id, compte_rendu_uid, acteur_uid, code_grammaire, row_hash, legislature_snapshot)
             VALUES ('IT_PRES_P1', 'CR_IT_PRES_08', $1, 'PAROLE_GENERIQUE', $2, $3)`, [A, h('p1'), LEG]);
        await pool.query(
            `INSERT INTO debats_interventions_orateurs (intervention_id, ordre, acteur_uid, row_hash, legislature_snapshot)
             VALUES ('IT_PRES_P1', 0, $1, $2, $3)`, [A, h('o1'), LEG]);

        // C (législature précédente) : député en décembre 2000 ; deux scrutins, il vote au premier.
        await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [C, h(C), LEG_PRECEDENTE]);
        await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [C, h(`d-${C}`), LEG_PRECEDENTE]);
        await mandat('PM_IT_PRES_C_AN', C, 'ASSEMBLEE', 'PO_IT_PRES_AN98', '2000-12-01', '2000-12-31', LEG_PRECEDENTE);
        // A était déjà député dans la législature précédente (réélu) : attendu aux deux scrutins, ne vote pas.
        await mandat('PM_IT_PRES_A_AN98', A, 'ASSEMBLEE', 'PO_IT_PRES_AN98', '2000-12-01', '2000-12-31', LEG_PRECEDENTE);
        await scrutin('VT_IT_PRES_98A', '2000-12-15', LEG_PRECEDENTE);
        await scrutin('VT_IT_PRES_98B', '2000-12-18', LEG_PRECEDENTE);
        await vote('VT_IT_PRES_98A', C, false, LEG_PRECEDENTE);

        // D (législature 97) : député du 1er janvier au 15 février 1999 (fin de mandat un mois
        // après sa nomination au Gouvernement le 18 janvier). Un ancien mandat GOUVERNEMENT,
        // commencé avant son élection et sans date de fin, ne coupe rien. Scrutins le 7 et le 20,
        // il ne vote à aucun : attendu le 7 (absent), plus attendu le 20 (ministre).
        await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [D, h(D), LEG_MINISTRE]);
        await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [D, h(`d-${D}`), LEG_MINISTRE]);
        await mandat('PM_IT_PRES_D_AN', D, 'ASSEMBLEE', 'PO_IT_PRES_AN97', '1999-01-01', '1999-02-15', LEG_MINISTRE);
        await mandat('PM_IT_PRES_D_GOUV_ANCIEN', D, 'GOUVERNEMENT', 'PO_IT_PRES_GOUV', '1998-06-01', null, LEG_MINISTRE);
        await mandat('PM_IT_PRES_D_GOUV', D, 'GOUVERNEMENT', 'PO_IT_PRES_GOUV', '1999-01-18', null, LEG_MINISTRE);
        await scrutin('VT_IT_PRES_97A', '1999-01-07', LEG_MINISTRE);
        await scrutin('VT_IT_PRES_97B', '1999-01-20', LEG_MINISTRE);

        // E (législature 96) : député en janvier 1998. Une motion de censure n'enregistre que
        // les « pour » : elle ne rend pas la séance observable et sort de la participation,
        // mais la voter reste une présence.
        //   - le 6 : un scrutin ordinaire et une censure, il vote aux deux ;
        //   - le 13 : une censure seule, il la vote (présent, non attendu) ;
        //   - le 14 : une censure seule, il ne la vote pas (séance tenue, non attendu).
        await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [E, h(E), LEG_CENSURE]);
        await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [E, h(`d-${E}`), LEG_CENSURE]);
        await mandat('PM_IT_PRES_E_AN', E, 'ASSEMBLEE', 'PO_IT_PRES_AN96', '1998-01-01', '1998-01-31', LEG_CENSURE);
        await scrutin('VT_IT_PRES_96_SPO', '1998-01-06', LEG_CENSURE, 'SPO');
        await scrutin('VT_IT_PRES_96_MOC1', '1998-01-06', LEG_CENSURE, 'MOC');
        await scrutin('VT_IT_PRES_96_MOC2', '1998-01-13', LEG_CENSURE, 'MOC');
        await scrutin('VT_IT_PRES_96_MOC3', '1998-01-14', LEG_CENSURE, 'MOC');
        await vote('VT_IT_PRES_96_SPO', E, false, LEG_CENSURE);
        await vote('VT_IT_PRES_96_MOC1', E, false, LEG_CENSURE);
        await vote('VT_IT_PRES_96_MOC2', E, false, LEG_CENSURE);

        // F (législature 95) : député en janvier 1997, ministre du 10 au 12 puis de retour
        // sur son siège (comme un gouvernement renversé en quelques jours). Scrutins :
        //   - le 5 : il préside la séance (non-votant statutaire « PAN ») ;
        //   - le 11 : il est ministre, pas attendu ;
        //   - le 20 : de retour, il vote.
        await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [F, h(F), LEG_RETOUR]);
        await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [F, h(`d-${F}`), LEG_RETOUR]);
        await mandat('PM_IT_PRES_F_AN', F, 'ASSEMBLEE', 'PO_IT_PRES_AN95', '1997-01-01', '1997-01-31', LEG_RETOUR);
        await mandat('PM_IT_PRES_F_GOUV', F, 'GOUVERNEMENT', 'PO_IT_PRES_GOUV', '1997-01-10', '1997-01-12', LEG_RETOUR);
        await scrutin('VT_IT_PRES_95A', '1997-01-05', LEG_RETOUR);
        await scrutin('VT_IT_PRES_95B', '1997-01-11', LEG_RETOUR);
        await scrutin('VT_IT_PRES_95C', '1997-01-20', LEG_RETOUR);
        await pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, position, cause_position, row_hash, legislature_snapshot)
             VALUES ('VT_IT_PRES_95A', $1, 'non_votant', 'PAN', $2, $3)`, [F, h('95A-F'), LEG_RETOUR]);
        await vote('VT_IT_PRES_95C', F, false, LEG_RETOUR);

        for (const [domain, views] of CHAINE) {
            for (const view of views) await runSqlFile(pool, path.join(aggregationScriptsDir(domain), `${view}.sql`));
        }
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('mv_deputes_presence_jour : jours attendus, présence par source, groupe du jour', async () => {
        const jours = (await pool.query(
            `SELECT acteur_uid, to_char(jour, 'MM-DD') AS jour, groupe_uid, seance_observable, attendu, present,
                    present_seance, present_commission, votes_personnels, votes_par_delegation, convocations, presences_hors_mandat
             FROM mv_deputes_presence_jour WHERE legislature = $1 ORDER BY acteur_uid, jour`, [LEG])).rows;

        expect(jours).toEqual([
            // A : vote le 7 (présent) ; le 8 parole un jour sans scrutin (présent, non attendu) ;
            // le 20 vote par délégation seulement (absent) ; le 21 commission (présent).
            { acteur_uid: A, jour: '01-07', groupe_uid: G1, seance_observable: true, attendu: true, present: true, present_seance: true, present_commission: false, votes_personnels: 1, votes_par_delegation: 0, convocations: 0, presences_hors_mandat: 0 },
            { acteur_uid: A, jour: '01-08', groupe_uid: G1, seance_observable: false, attendu: false, present: true, present_seance: true, present_commission: false, votes_personnels: 0, votes_par_delegation: 0, convocations: 0, presences_hors_mandat: 0 },
            { acteur_uid: A, jour: '01-20', groupe_uid: G2, seance_observable: true, attendu: true, present: false, present_seance: false, present_commission: false, votes_personnels: 0, votes_par_delegation: 1, convocations: 0, presences_hors_mandat: 0 },
            { acteur_uid: A, jour: '01-21', groupe_uid: G2, seance_observable: false, attendu: true, present: true, present_seance: false, present_commission: true, votes_personnels: 0, votes_par_delegation: 0, convocations: 1, presences_hors_mandat: 0 },
            // B : arrivé le 10 (rien avant) ; vote le 20 ; présent le 21 à une commission dont il n'est pas membre.
            { acteur_uid: B, jour: '01-20', groupe_uid: G1, seance_observable: true, attendu: true, present: true, present_seance: true, present_commission: false, votes_personnels: 1, votes_par_delegation: 0, convocations: 0, presences_hors_mandat: 0 },
            { acteur_uid: B, jour: '01-21', groupe_uid: G1, seance_observable: false, attendu: false, present: true, present_seance: false, present_commission: true, votes_personnels: 0, votes_par_delegation: 0, convocations: 0, presences_hors_mandat: 1 },
        ]);
    });

    it('agg_methodologie_mesures : les chiffres cités par le site, par législature', async () => {
        const { rows } = await pool.query(
            `SELECT to_char(donnees_au, 'YYYY-MM-DD') AS donnees_au, votes_exprimes::int, votes_par_delegation::int,
                    jours_seance_sans_scrutin, orateurs_moyens_sans_scrutin::float, presence_mediane
             FROM agg_methodologie_mesures WHERE legislature = $1`, [LEG]);
        // Trois votes exprimés dont un par délégation ; le 8, séance sans scrutin avec un orateur ;
        // aucun député n'atteint 50 jours attendus : pas de médiane.
        expect(rows).toEqual([{ donnees_au: '2001-01-20', votes_exprimes: 3, votes_par_delegation: 1, jours_seance_sans_scrutin: 1, orateurs_moyens_sans_scrutin: 1, presence_mediane: null }]);
    });

    it('ministre : plus attendu dès sa nomination au Gouvernement, pas un mois plus tard', async () => {
        const jours = (await pool.query(
            `SELECT to_char(jour, 'YYYY-MM-DD') AS jour, attendu, present
             FROM mv_deputes_presence_jour WHERE acteur_uid = $1 ORDER BY jour`, [D])).rows;
        expect(jours).toEqual([{ jour: '1999-01-07', attendu: true, present: false }]);

        const { rows } = await pool.query(
            `SELECT jours_attendus, scrutins FROM agg_deputes_presence WHERE acteur_uid = $1 AND legislature = $2`, [D, LEG_MINISTRE]);
        expect(rows).toEqual([{ jours_attendus: 1, scrutins: 1 }]);
    });

    it('ministre quelques jours : attendu de nouveau dès son retour sur le siège', async () => {
        const jours = (await pool.query(
            `SELECT to_char(jour, 'MM-DD') AS jour, attendu, scrutins_jour, non_votants_statutaires, votes_personnels
             FROM mv_deputes_presence_jour WHERE acteur_uid = $1 ORDER BY jour`, [F])).rows;
        expect(jours).toEqual([
            { jour: '01-05', attendu: true, scrutins_jour: 1, non_votants_statutaires: 1, votes_personnels: 0 },
            { jour: '01-20', attendu: true, scrutins_jour: 1, non_votants_statutaires: 0, votes_personnels: 1 },
        ]);
    });

    it('non-votant statutaire (président de séance) : hors dénominateur de la participation', async () => {
        const { rows } = await pool.query(
            `SELECT scrutins, votes_personnels, taux_participation_scrutins::float
             FROM agg_deputes_presence WHERE acteur_uid = $1 AND legislature = $2`, [F, LEG_RETOUR]);
        // 1 vote sur 2 scrutins attendus, dont 1 où il ne pouvait pas voter : 1 / 1.
        expect(rows).toEqual([{ scrutins: 2, votes_personnels: 1, taux_participation_scrutins: 100 }]);
    });

    it('motion de censure : ne rend pas la séance observable, hors participation, mais la voter est une présence', async () => {
        const jours = (await pool.query(
            `SELECT to_char(jour, 'MM-DD') AS jour, jour_seance, seance_observable, attendu, present, present_seance,
                    scrutins_jour, votes_personnels, votes_censure
             FROM mv_deputes_presence_jour WHERE acteur_uid = $1 ORDER BY jour`, [E])).rows;
        expect(jours).toEqual([
            { jour: '01-06', jour_seance: true, seance_observable: true, attendu: true, present: true, present_seance: true, scrutins_jour: 1, votes_personnels: 1, votes_censure: 1 },
            { jour: '01-13', jour_seance: true, seance_observable: false, attendu: false, present: true, present_seance: true, scrutins_jour: 0, votes_personnels: 0, votes_censure: 1 },
            { jour: '01-14', jour_seance: true, seance_observable: false, attendu: false, present: false, present_seance: false, scrutins_jour: 0, votes_personnels: 0, votes_censure: 0 },
        ]);

        const { rows } = await pool.query(
            `SELECT jours_attendus, jours_presents, scrutins, votes_personnels, taux_participation_scrutins::float,
                    jours_presence_non_attendus, jours_vote
             FROM agg_deputes_presence WHERE acteur_uid = $1 AND legislature = $2`, [E, LEG_CENSURE]);
        // Participation : 1 vote sur 1 scrutin (la censure du 6 n'est ni au numérateur ni au dénominateur).
        expect(rows).toEqual([{ jours_attendus: 1, jours_presents: 1, scrutins: 1, votes_personnels: 1,
            taux_participation_scrutins: 100, jours_presence_non_attendus: 1, jours_vote: 2 }]);
    });

    it('agg_deputes_presence : taux global, séance, commission, scrutins', async () => {
        const rows = (await pool.query(
            `SELECT acteur_uid, jours_attendus, jours_presents, taux_presence::float, taux_presence_seance::float,
                    taux_presence_commission::float, taux_participation_scrutins::float, votes_par_delegation, jours_presence_non_attendus
             FROM agg_deputes_presence WHERE legislature = $1 ORDER BY acteur_uid`, [LEG])).rows;

        expect(rows).toEqual([
            { acteur_uid: A, jours_attendus: 3, jours_presents: 2, taux_presence: 66.7, taux_presence_seance: 50, taux_presence_commission: 100, taux_participation_scrutins: 50, votes_par_delegation: 1, jours_presence_non_attendus: 1 },
            { acteur_uid: B, jours_attendus: 1, jours_presents: 1, taux_presence: 100, taux_presence_seance: 100, taux_presence_commission: null, taux_participation_scrutins: 100, votes_par_delegation: 0, jours_presence_non_attendus: 1 },
        ]);
    });

    it('volume : jours de présence toutes sources (attendus ou non), par source, moyenne par mois actif', async () => {
        const rows = (await pool.query(
            `SELECT acteur_uid, jours_presence, jours_vote, jours_debat, jours_commission, mois_actifs, jours_presence_par_mois::float
             FROM agg_deputes_presence WHERE legislature = $1 ORDER BY acteur_uid`, [LEG])).rows;

        expect(rows).toEqual([
            // A : vote le 7, parole le 8 (hors taux), commission le 21 ; le 20 (délégation) ne compte pas.
            { acteur_uid: A, jours_presence: 3, jours_vote: 1, jours_debat: 1, jours_commission: 1, mois_actifs: 1, jours_presence_par_mois: 3 },
            // B : vote le 20, commission (hors mandat) le 21.
            { acteur_uid: B, jours_presence: 2, jours_vote: 1, jours_debat: 0, jours_commission: 1, mois_actifs: 1, jours_presence_par_mois: 2 },
        ]);

        const assemblee = (await pool.query(
            `SELECT jours_presence, mois_deputes_actifs, jours_presence_par_mois::float FROM agg_assemblee_presence WHERE legislature = $1`, [LEG])).rows;
        expect(assemblee).toEqual([{ jours_presence: 5, mois_deputes_actifs: 2, jours_presence_par_mois: 2.5 }]);

        const mensuelle = (await pool.query(
            `SELECT jours_presence, jours_presence_par_depute::float FROM agg_assemblee_presence_mensuelle WHERE legislature = $1`, [LEG])).rows;
        expect(mensuelle).toEqual([{ jours_presence: 5, jours_presence_par_depute: 2.5 }]);
    });

    it('agg_deputes_presence_annuelle : année civile, parlementaire (oct. → sept.) et de mandat', async () => {
        const rows = (await pool.query(
            `SELECT acteur_uid, type_periode, periode, to_char(periode_debut, 'YYYY-MM-DD') AS debut,
                    to_char(periode_fin, 'YYYY-MM-DD') AS fin, jours_presence, taux_presence::float
             FROM agg_deputes_presence_annuelle WHERE legislature = $1 ORDER BY acteur_uid, type_periode`, [LEG])).rows;

        expect(rows).toEqual([
            { acteur_uid: A, type_periode: 'civile', periode: '2001', debut: '2001-01-01', fin: '2001-12-31', jours_presence: 3, taux_presence: 66.7 },
            { acteur_uid: A, type_periode: 'mandat', periode: '1', debut: '2001-01-01', fin: '2001-12-31', jours_presence: 3, taux_presence: 66.7 },
            { acteur_uid: A, type_periode: 'parlementaire', periode: '2000-2001', debut: '2000-10-01', fin: '2001-09-30', jours_presence: 3, taux_presence: 66.7 },
            { acteur_uid: B, type_periode: 'civile', periode: '2001', debut: '2001-01-01', fin: '2001-12-31', jours_presence: 2, taux_presence: 100 },
            // Année de mandat de B : depuis sa propre prise de fonction (10 janvier).
            { acteur_uid: B, type_periode: 'mandat', periode: '1', debut: '2001-01-10', fin: '2002-01-09', jours_presence: 2, taux_presence: 100 },
            { acteur_uid: B, type_periode: 'parlementaire', periode: '2000-2001', debut: '2000-10-01', fin: '2001-09-30', jours_presence: 2, taux_presence: 100 },
        ]);
    });

    it('agg_groupes / agg_assemblee _annuelle : civile et parlementaire ; année de mandat pour l\'Assemblée seulement', async () => {
        const groupes = (await pool.query(
            `SELECT groupe_uid, type_periode, periode, jours_presence, taux_presence::float
             FROM agg_groupes_presence_annuelle WHERE legislature = $1 ORDER BY groupe_uid, type_periode`, [LEG])).rows;
        expect(groupes).toEqual([
            { groupe_uid: G1, type_periode: 'civile', periode: '2001', jours_presence: 4, taux_presence: 100 },
            { groupe_uid: G1, type_periode: 'parlementaire', periode: '2000-2001', jours_presence: 4, taux_presence: 100 },
            { groupe_uid: G2, type_periode: 'civile', periode: '2001', jours_presence: 1, taux_presence: 50 },
            { groupe_uid: G2, type_periode: 'parlementaire', periode: '2000-2001', jours_presence: 1, taux_presence: 50 },
        ]);

        const assemblee = (await pool.query(
            `SELECT type_periode, periode, to_char(periode_debut, 'YYYY-MM-DD') AS debut, to_char(periode_fin, 'YYYY-MM-DD') AS fin,
                    jours_presence, jours_presence_par_mois::float, taux_presence::float
             FROM agg_assemblee_presence_annuelle WHERE legislature = $1 ORDER BY type_periode`, [LEG])).rows;
        expect(assemblee).toEqual([
            { type_periode: 'civile', periode: '2001', debut: '2001-01-01', fin: '2001-12-31', jours_presence: 5, jours_presence_par_mois: 2.5, taux_presence: 75 },
            // Année de mandat : par rang, chacun depuis sa prise de fonction
            // (A le 1er janvier, B le 10) — bornes extrêmes sur les deux.
            { type_periode: 'mandat', periode: '1', debut: '2001-01-01', fin: '2002-01-09', jours_presence: 5, jours_presence_par_mois: 2.5, taux_presence: 75 },
            { type_periode: 'parlementaire', periode: '2000-2001', debut: '2000-10-01', fin: '2001-09-30', jours_presence: 5, jours_presence_par_mois: 2.5, taux_presence: 75 },
        ]);
    });

    it('agg_assemblee_presence_jour et _jour_semaine : une ligne par jour, puis le rythme de la semaine', async () => {
        const jours = (await pool.query(
            `SELECT to_char(jour, 'MM-DD') AS jour, jour_semaine, seance_observable, deputes_attendus, deputes_presents,
                    deputes_en_seance, deputes_en_mandat, deputes_presents_total, scrutins
             FROM agg_assemblee_presence_jour WHERE legislature = $1 ORDER BY jour`, [LEG])).rows;
        expect(jours).toEqual([
            // 7 janvier 2001 : un dimanche (ISO 7) — jours fictifs, seul l'enchaînement compte ici.
            { jour: '01-07', jour_semaine: 7, seance_observable: true, deputes_attendus: 1, deputes_presents: 1, deputes_en_seance: 1, deputes_en_mandat: 1, deputes_presents_total: 1, scrutins: 1 },
            { jour: '01-08', jour_semaine: 1, seance_observable: false, deputes_attendus: 0, deputes_presents: 0, deputes_en_seance: 0, deputes_en_mandat: null, deputes_presents_total: 1, scrutins: 0 },
            { jour: '01-20', jour_semaine: 6, seance_observable: true, deputes_attendus: 2, deputes_presents: 1, deputes_en_seance: 1, deputes_en_mandat: 2, deputes_presents_total: 1, scrutins: 1 },
            { jour: '01-21', jour_semaine: 7, seance_observable: false, deputes_attendus: 1, deputes_presents: 1, deputes_en_seance: 0, deputes_en_mandat: null, deputes_presents_total: 2, scrutins: 0 },
        ]);

        const semaine = (await pool.query(
            `SELECT jour_semaine, jours, jours_seance, taux_presence::float, taux_presence_seance::float
             FROM agg_assemblee_presence_jour_semaine WHERE legislature = $1 ORDER BY jour_semaine`, [LEG])).rows;
        expect(semaine).toEqual([
            { jour_semaine: 1, jours: 0, jours_seance: 0, taux_presence: null, taux_presence_seance: null },
            { jour_semaine: 6, jours: 1, jours_seance: 1, taux_presence: 50, taux_presence_seance: 50 },
            // Dimanches : le 7 (séance, 1/1) et le 21 (commission, 1/1).
            { jour_semaine: 7, jours: 2, jours_seance: 1, taux_presence: 100, taux_presence_seance: 100 },
        ]);
    });

    it('agg_groupes_presence : chaque jour compte pour le groupe du député ce jour-là (taux pondérés)', async () => {
        const rows = (await pool.query(
            `SELECT groupe_uid, nb_deputes, jours_attendus, jours_presents, taux_presence::float
             FROM agg_groupes_presence WHERE legislature = $1 ORDER BY groupe_uid`, [LEG])).rows;

        expect(rows).toEqual([
            { groupe_uid: G1, nb_deputes: 2, jours_attendus: 2, jours_presents: 2, taux_presence: 100 }, // A le 7, B le 20
            { groupe_uid: G2, nb_deputes: 1, jours_attendus: 2, jours_presents: 1, taux_presence: 50 }, // A le 20 (délégation), le 21
        ]);
    });

    it('agg_groupes_presence_mensuelle : groupe du député ce jour-là, par mois', async () => {
        const rows = (await pool.query(
            `SELECT groupe_uid, to_char(mois, 'YYYY-MM') AS mois, nb_deputes, effectif_moyen::float, jours_attendus, jours_presents,
                    taux_presence::float, convocations, taux_presence_commission::float, jours_presence, jours_presence_par_depute::float
             FROM agg_groupes_presence_mensuelle WHERE legislature = $1 ORDER BY groupe_uid, mois`, [LEG])).rows;

        expect(rows).toEqual([
            // G1 : A le 7 (vote) et le 8 (parole, non attendu) ; B le 20 (vote) et le 21 (commission hors mandat).
            // Effectif moyen : 1 député le 7, 1 le 20 (A est passé en G2) ; actifs : A et B → 4 / 2.
            { groupe_uid: G1, mois: '2001-01', nb_deputes: 2, effectif_moyen: 1, jours_attendus: 2, jours_presents: 2, taux_presence: 100, convocations: 0, taux_presence_commission: null, jours_presence: 4, jours_presence_par_depute: 2 },
            // G2 : A le 20 (délégation, absent) et le 21 (commission, présent).
            { groupe_uid: G2, mois: '2001-01', nb_deputes: 1, effectif_moyen: 1, jours_attendus: 2, jours_presents: 1, taux_presence: 50, convocations: 1, taux_presence_commission: 100, jours_presence: 1, jours_presence_par_depute: 1 },
        ]);
    });

    it('agg_assemblee_presence et les vues mensuelles', async () => {
        const assemblee = (await pool.query(
            `SELECT jours_attendus, jours_presents, taux_presence::float, effectif_moyen::float FROM agg_assemblee_presence WHERE legislature = $1`, [LEG])).rows;
        // Effectif moyen : 1 député le 7 (B pas encore élu), 2 le 20 → 1,5.
        expect(assemblee).toEqual([{ jours_attendus: 4, jours_presents: 3, taux_presence: 75, effectif_moyen: 1.5 }]);

        const mensuelle = (await pool.query(
            `SELECT to_char(mois, 'YYYY-MM') AS mois, jours_attendus, taux_presence::float FROM agg_assemblee_presence_mensuelle WHERE legislature = $1`, [LEG])).rows;
        expect(mensuelle).toEqual([{ mois: '2001-01', jours_attendus: 4, taux_presence: 75 }]);

        const deputeMensuel = (await pool.query(
            `SELECT acteur_uid, taux_presence::float FROM agg_deputes_presence_mensuelle WHERE legislature = $1 ORDER BY acteur_uid`, [LEG])).rows;
        expect(deputeMensuel).toEqual([{ acteur_uid: A, taux_presence: 66.7 }, { acteur_uid: B, taux_presence: 100 }]);
    });

    describe('Assemblée, toutes législatures confondues (legislature IS NULL)', () => {
        // Rien de propre aux numéros : la ligne NULL somme les lignes par législature,
        // quelles qu'elles soient. Le scénario met une année parlementaire à cheval :
        // C (législature précédente) en décembre 2000, A et B (législature suivante) en janvier 2001.

        it('agg_assemblee_presence : la ligne NULL somme les jours de chaque législature', async () => {
            const { rows: [toutes] } = await pool.query(
                `SELECT jours_attendus, jours_presents FROM agg_assemblee_presence WHERE legislature IS NULL`);
            const { rows: [somme] } = await pool.query(
                `SELECT SUM(jours_attendus)::int AS jours_attendus, SUM(jours_presents)::int AS jours_presents
                 FROM agg_assemblee_presence WHERE legislature IS NOT NULL`);
            expect(toutes).toEqual(somme);
        });

        it('année parlementaire à cheval : une seule ligne, jours sommés (pas la moyenne des taux)', async () => {
            const rows = (await pool.query(
                `SELECT legislature, jours_attendus, jours_presents, taux_presence::float
                 FROM agg_assemblee_presence_annuelle
                 WHERE type_periode = 'parlementaire' AND periode = '2000-2001'
                 ORDER BY legislature NULLS LAST`)).rows;
            expect(rows).toEqual([
                // Législature précédente : C (2 attendus, 1 présent) et A (2 attendus, absent).
                { legislature: LEG_PRECEDENTE, jours_attendus: 4, jours_presents: 1, taux_presence: 25 },
                { legislature: LEG, jours_attendus: 4, jours_presents: 3, taux_presence: 75 },
                // (1 + 3) / (4 + 4) = 50 % — la moyenne des taux aurait donné la même chose ici
                // par hasard (25 et 75) ; voir le cas du député ci-dessous, où elle diffère.
                { legislature: null, jours_attendus: 8, jours_presents: 4, taux_presence: 50 },
            ]);
        });

        it('pas d\'année de mandat combinée ; années civiles séparées quand elles ne se chevauchent pas', async () => {
            const { rows: mandat } = await pool.query(
                `SELECT 1 FROM agg_assemblee_presence_annuelle WHERE legislature IS NULL AND type_periode = 'mandat'`);
            expect(mandat).toEqual([]);

            const civiles = (await pool.query(
                `SELECT periode, jours_attendus FROM agg_assemblee_presence_annuelle
                 WHERE legislature IS NULL AND type_periode = 'civile' AND periode IN ('2000', '2001') ORDER BY periode`)).rows;
            expect(civiles).toEqual([{ periode: '2000', jours_attendus: 4 }, { periode: '2001', jours_attendus: 4 }]);
        });

        it('mensuelle, jour et jour de la semaine : une ligne NULL par mois / jour / jour de la semaine', async () => {
            const mois = (await pool.query(
                `SELECT to_char(mois, 'YYYY-MM') AS mois, jours_attendus FROM agg_assemblee_presence_mensuelle
                 WHERE legislature IS NULL AND mois BETWEEN '2000-12-01' AND '2001-01-01' ORDER BY mois`)).rows;
            expect(mois).toEqual([{ mois: '2000-12', jours_attendus: 4 }, { mois: '2001-01', jours_attendus: 4 }]);

            const jours = (await pool.query(
                `SELECT to_char(jour, 'YYYY-MM-DD') AS jour, deputes_attendus, deputes_presents FROM agg_assemblee_presence_jour
                 WHERE legislature IS NULL AND jour BETWEEN '2000-12-01' AND '2000-12-31' ORDER BY jour`)).rows;
            expect(jours).toEqual([
                { jour: '2000-12-15', deputes_attendus: 2, deputes_presents: 1 },
                { jour: '2000-12-18', deputes_attendus: 2, deputes_presents: 0 },
            ]);

            // Ligne NULL du jour de la semaine = agrégat des jours NULL (chaque jour une fois).
            const { rows: [semaine] } = await pool.query(
                `SELECT SUM(jours)::int AS jours FROM agg_assemblee_presence_jour_semaine WHERE legislature IS NULL`);
            const { rows: [joursNull] } = await pool.query(
                `SELECT COUNT(*) FILTER (WHERE deputes_attendus > 0)::int AS jours FROM agg_assemblee_presence_jour WHERE legislature IS NULL`);
            expect(semaine).toEqual(joursNull);
        });
    });

    describe('Député réélu, toutes législatures confondues (legislature IS NULL)', () => {
        // A : 2 jours attendus sans présence dans la législature précédente, 3 attendus
        // dont 2 présents dans la suivante.

        it('agg_deputes_presence : une ligne NULL qui somme ses mandats successifs', async () => {
            const rows = (await pool.query(
                `SELECT legislature, jours_attendus, jours_presents, taux_presence::float
                 FROM agg_deputes_presence WHERE acteur_uid = $1 ORDER BY legislature NULLS LAST`, [A])).rows;
            expect(rows).toEqual([
                { legislature: LEG_PRECEDENTE, jours_attendus: 2, jours_presents: 0, taux_presence: 0 },
                { legislature: LEG, jours_attendus: 3, jours_presents: 2, taux_presence: 66.7 },
                // 2 / 5 = 40 % — la moyenne des deux taux aurait donné 33,3 %.
                { legislature: null, jours_attendus: 5, jours_presents: 2, taux_presence: 40 },
            ]);
        });

        it('annuelle : année parlementaire à cheval calculée sur l\'année entière, pas d\'année de mandat combinée', async () => {
            const rows = (await pool.query(
                `SELECT type_periode, periode, jours_attendus, taux_presence::float
                 FROM agg_deputes_presence_annuelle WHERE acteur_uid = $1 AND legislature IS NULL ORDER BY type_periode, periode`, [A])).rows;
            expect(rows).toEqual([
                { type_periode: 'civile', periode: '2000', jours_attendus: 2, taux_presence: 0 },
                { type_periode: 'civile', periode: '2001', jours_attendus: 3, taux_presence: 66.7 },
                { type_periode: 'parlementaire', periode: '2000-2001', jours_attendus: 5, taux_presence: 40 },
            ]);
        });

        it('mensuelle : une ligne NULL par mois', async () => {
            const rows = (await pool.query(
                `SELECT to_char(mois, 'YYYY-MM') AS mois, jours_attendus FROM agg_deputes_presence_mensuelle
                 WHERE acteur_uid = $1 AND legislature IS NULL ORDER BY mois`, [A])).rows;
            expect(rows).toEqual([{ mois: '2000-12', jours_attendus: 2 }, { mois: '2001-01', jours_attendus: 3 }]);
        });
    });
});
