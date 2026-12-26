import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// Score d'activité : mv_deputes_score_valeurs, agg_deputes_score et agg_groupes_score.
// Législature fictive 91, en 2001.
//
// Les vues lues en amont (présence, scores par thème) sont remplacées par des tables
// de fixtures dans un schéma à part, placé devant public dans le search_path : chaque
// valeur attendue se calcule à la main, sans toucher aux vues de la base.
const LEG = 91;
const SCHEMA = 'it_score';
const vue = (nom: string) => path.join(aggregationScriptsDir('score'), `${nom}.sql`);

async function creerSchema(): Promise<Pool> {
    const admin = createTestPool();
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.query(`CREATE SCHEMA ${SCHEMA}`);
    await admin.end();
    return createTestPool({ options: `-c search_path=${SCHEMA},public` });
}

async function supprimerSchema(pool: Pool) {
    await pool.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await pool.end();
}

describe('mv_deputes_score_valeurs (integration)', () => {
    let pool: Pool;
    const D1 = 'PA_IT_SC_1';
    const D2 = 'PA_IT_SC_2';
    const PRESIDENT = 'PA_IT_SC_P';
    const h = (s: string) => `it-sc-${s}`;

    async function nettoyer() {
        for (const [table, colonne] of [
            ['votes_deputes', 'scrutin_uid'], ['scrutins', 'uid'], ['mandats', 'uid'], ['questions', 'uid'],
            ['amendements', 'uid'], ['acte_rapporteur', 'acte_uid'], ['acte_legislatif', 'uid'], ['dossier_parlementaire', 'uid'],
        ]) {
            await pool.query(`DELETE FROM public.${table} WHERE ${colonne} LIKE 'IT_SC%'`);
        }
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2, $3)`, [D1, D2, PRESIDENT]);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2, $3)`, [D1, D2, PRESIDENT]);
    }

    const mandat = (uid: string, acteur: string, type: string, debut: string, fin: string, qualite = 'Membre') =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, 0, 0, $7, $7, $7, 'PO_IT_SC_AN', $8, $3)`,
            [uid, acteur, LEG, type, debut, fin, qualite, h(uid)]);

    const scrutin = (uid: string, date: string, type: string) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

    const vote = (scrutinUid: string, acteur: string, position: string, cause?: string) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, position, cause_position, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [scrutinUid, acteur, position, cause ?? null, h(`${scrutinUid}-${acteur}`), LEG]);

    beforeAll(async () => {
        pool = await creerSchema();
        await nettoyer();

        await pool.query(`CREATE TABLE agg_deputes_presence (legislature int, acteur_uid text, mois_actifs int,
                                                             convocations int, presences_commission int, prises_de_parole int)`);
        await pool.query(`CREATE TABLE mv_deputes_presence_jour (legislature int, acteur_uid text, groupe_uid text, jour date)`);
        await pool.query(
            `INSERT INTO agg_deputes_presence VALUES
                 ($1, $2, 10, 8, 6, 25), ($1, $3, 12, 0, 0, 0), ($1, $4, 12, 4, 4, 100), (NULL, $2, 1, 1, 1, 1)`,
            [LEG, D1, D2, PRESIDENT]);
        // D1 : 3 jours en GA, 2 en GB. D2 : égalité, GB plus récent.
        await pool.query(
            `INSERT INTO mv_deputes_presence_jour VALUES
                 ($1, $2, 'GA', '2001-01-01'), ($1, $2, 'GA', '2001-01-02'), ($1, $2, 'GA', '2001-01-03'),
                 ($1, $2, 'GB', '2001-02-01'), ($1, $2, 'GB', '2001-02-02'),
                 ($1, $3, 'GA', '2001-01-01'), ($1, $3, 'GB', '2001-02-01')`,
            [LEG, D1, D2]);

        for (const d of [D1, D2, PRESIDENT]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(`d-${d}`), LEG]);
            await mandat(`IT_SC_PM_${d}`, d, 'ASSEMBLEE', '2001-01-01', '2001-12-31');
        }
        await mandat('IT_SC_PM_PRES', PRESIDENT, 'BUREAU', '2001-01-02', '2001-12-31', 'Président');
        await mandat('IT_SC_PM_GOUV', D1, 'GOUVERNEMENT', '2001-03-01', '2001-03-31');

        await scrutin('IT_SC_SPS1', '2001-01-10', 'SPS');
        await scrutin('IT_SC_SPS2', '2001-02-10', 'SPS');
        await scrutin('IT_SC_SPO1', '2001-01-10', 'SPO');
        await scrutin('IT_SC_SPO2', '2001-03-10', 'SPO'); // D1 au Gouvernement
        await scrutin('IT_SC_SPO3', '2002-01-10', 'SPO'); // après le mandat
        await scrutin('IT_SC_MOC', '2001-01-20', 'MOC');  // hors périmètre

        await vote('IT_SC_SPS1', D1, 'pour');
        await vote('IT_SC_SPS2', D1, 'non_votant', 'MG'); // statutaire : retiré
        await vote('IT_SC_SPO1', D1, 'contre');
        await vote('IT_SC_SPS1', D2, 'abstention');
        await vote('IT_SC_SPO1', D2, 'non_votant');       // sans cause statutaire : attendu, non exprimé
        await vote('IT_SC_SPO2', D2, 'pour');

        for (let i = 1; i <= 5; i++) {
            await pool.query(
                `INSERT INTO questions (uid, type_question, legislature, acteur_uid, row_hash, legislature_snapshot)
                 VALUES ($1, 'QE', $2, $3, $4, $2)`, [`IT_SC_Q${i}`, LEG, D1, h(`q${i}`)]);
        }
        // 20 amendements dont 2 adoptés.
        await pool.query(
            `INSERT INTO amendements (uid, acteur_uid, sort, row_hash, legislature_snapshot, legislature)
             SELECT 'IT_SC_AM' || i, $1, CASE WHEN i <= 2 THEN 'Adopté' ELSE 'Rejeté' END, 'it-sc-am' || i, $2::int, $2::int
             FROM generate_series(1, 20) AS i`, [D1, LEG]);
        for (const dossier of ['A', 'B']) {
            await pool.query(
                `INSERT INTO dossier_parlementaire (uid, legislature, titre, row_hash, legislature_snapshot)
                 VALUES ($1, $2, 'it', $3, $4)`, [`IT_SC_DOS_${dossier}`, LEG, h(`dos${dossier}`), LEG]);
        }
        // Rapporteur de 3 actes sur 2 dossiers : 2 rapports.
        for (const [acte, dossier] of [['1', 'A'], ['2', 'A'], ['3', 'B']]) {
            await pool.query(
                `INSERT INTO acte_legislatif (uid, dossier_uid, type_acte, row_hash, legislature_snapshot)
                 VALUES ($1, $2, 'it', $3, $4)`, [`IT_SC_AL${acte}`, `IT_SC_DOS_${dossier}`, h(`al${acte}`), LEG]);
            await pool.query(
                `INSERT INTO acte_rapporteur (acte_uid, acteur_uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3, $4)`,
                [`IT_SC_AL${acte}`, D1, h(`ar${acte}`), LEG]);
        }

        await runSqlFile(pool, vue('mv_deputes_score_valeurs'));
    });

    afterAll(async () => {
        await nettoyer();
        await supprimerSchema(pool);
    });

    async function valeurs(acteur: string) {
        const { rows } = await pool.query(
            `SELECT theme, groupe_uid, valeur::float, base::int FROM mv_deputes_score_valeurs
             WHERE legislature = $1 AND acteur_uid = $2`, [LEG, acteur]);
        return Object.fromEntries(rows.map(r => [r.theme, [r.valeur, r.base, r.groupe_uid]]));
    }

    it('valeur et base de chaque thème', async () => {
        expect(await valeurs(D1)).toEqual({
            votes_solennels: [100, 1, 'GA'],        // SPS2 statutaire retiré
            scrutins_ordinaires: [100, 1, 'GA'],    // SPO2 au Gouvernement non attendu
            commission: [75, 8, 'GA'],              // 6 / 8
            interventions: [2.5, 10, 'GA'],         // 25 / 10 mois
            questions: [0.5, 10, 'GA'],             // 5 / 10
            amendements_deposes: [2, 10, 'GA'],     // 20 / 10
            amendements_adoptes: [0.2, 10, 'GA'],   // 2 / 10
            rapports: [2.4, 10, 'GA'],              // 2 × 12 / 10
        });
    });

    it('base nulle : valeur NULL ; sans activité : 0', async () => {
        expect(await valeurs(D2)).toEqual({
            votes_solennels: [50, 2, 'GB'],
            scrutins_ordinaires: [50, 2, 'GB'],
            commission: [null, 0, 'GB'],
            interventions: [0, 12, 'GB'],
            questions: [0, 12, 'GB'],
            amendements_deposes: [0, 12, 'GB'],
            amendements_adoptes: [0, 12, 'GB'],
            rapports: [0, 12, 'GB'],
        });
    });

    it('le président de l\'Assemblée est absent', async () => {
        expect(await valeurs(PRESIDENT)).toEqual({});
    });
});

describe('agg_deputes_score (integration)', () => {
    let pool: Pool;

    beforeAll(async () => {
        pool = await creerSchema();
        await pool.query(`CREATE TABLE agg_deputes_score_themes
                              (legislature int, acteur_uid text, groupe_uid text, poids numeric, percentile numeric)`);
        // D : même moyenne que B à 1e-18 près, ex æquo (arrondi à 12 décimales).
        await pool.query(
            `INSERT INTO agg_deputes_score_themes
             SELECT $1, a, 'G', p, c
             FROM (VALUES ('A', 60, 1.0), ('A', 40, 0.5),
                          ('B', 60, 0.5), ('B', 40, NULL),
                          ('C', 60, NULL), ('C', 40, 1.0),
                          ('D', 50, 0.500000000000000001), ('D', 50, NULL),
                          ('E', 60, 0), ('E', 40, 0),
                          ('F', 60, NULL), ('F', 40, NULL)) AS t(a, p, c)`, [LEG]);
        await runSqlFile(pool, vue('agg_deputes_score'));
    });

    afterAll(() => supprimerSchema(pool));

    it('moyenne pondérée, seuil de la moitié du poids, score, rang et ex æquo', async () => {
        const { rows } = await pool.query(
            `SELECT acteur_uid, poids_classes::float, ROUND(moyenne, 6)::float AS moyenne, score, rang, effectif
             FROM agg_deputes_score ORDER BY acteur_uid`);
        const ligne = (acteur_uid: string, poids_classes: number, moyenne: number | null,
                       score: number | null, rang: number | null, effectif: number | null) =>
            ({ acteur_uid, poids_classes, moyenne, score, rang, effectif });
        // Classés : A, B, D, E. score = députés moins bons × 100 / 3.
        expect(rows).toEqual([
            ligne('A', 100, 0.8, 100, 1, 4),            // 0,6 × 1 + 0,4 × 0,5
            ligne('B', 60, 0.5, 33, 2, 4),              // poids non compté redistribué
            ligne('C', 40, 1, null, null, null),        // moins de la moitié du poids
            ligne('D', 50, 0.5, 33, 2, 4),              // la moitié pile suffit
            ligne('E', 100, 0, 0, 4, 4),
            ligne('F', 0, null, null, null, null),
        ]);
    });
});

describe('agg_groupes_score (integration)', () => {
    let pool: Pool;
    // G5 : aucun membre classé. NI et TBD : hors classement. GX : non référencé.
    const GROUPES: [string, string][] = [
        ['1', 'S1'], ['2', 'S2'], ['3', 'S3'], ['4', 'S4'], ['5', 'S5'], ['NI', 'NI'], ['TBD', 'TBD'],
    ];
    const gid = (n: string) => `PO_IT_SC_G${n}`;

    async function nettoyer() {
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id LIKE 'PO_IT_SC%'`);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id LIKE 'PO_IT_SC%'`);
    }

    const membres = (groupe: string, nombre: number, score: number | null) =>
        pool.query(
            `INSERT INTO agg_deputes_score SELECT $1, $2, $3::int FROM generate_series(1, $4::int)`,
            [LEG, gid(groupe), score, nombre]);

    beforeAll(async () => {
        pool = await creerSchema();
        await nettoyer();
        for (const [n, code] of GROUPES) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [gid(n), `it-sc-g${n}`, LEG]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [gid(n), LEG, code]);
        }
        await pool.query(`CREATE TABLE agg_deputes_score (legislature int, groupe_uid text, score int)`);
        await membres('1', 8, 40);
        await membres('1', 7, 90);
        await membres('2', 7, 60);
        await membres('2', 7, 71);
        await membres('2', 2, null);
        await membres('3', 14, 99);
        await membres('4', 15, 40);
        await membres('5', 15, null);
        await membres('NI', 20, 100);
        await membres('TBD', 20, 100);
        await membres('X', 20, 100);
        await runSqlFile(pool, vue('agg_groupes_score'));
    });

    afterAll(async () => {
        await nettoyer();
        await supprimerSchema(pool);
    });

    it('médiane des membres classés, rang à partir de 15 membres', async () => {
        const { rows } = await pool.query(
            `SELECT groupe_uid, score, rang, effectif, nb_deputes FROM agg_groupes_score ORDER BY groupe_uid`);
        const ligne = (n: string, score: number | null, rang: number | null, effectif: number | null, nb_deputes: number) =>
            ({ groupe_uid: gid(n), score, rang, effectif, nb_deputes });
        expect(rows).toEqual([
            ligne('1', 40, 2, 3, 15),
            ligne('2', 65, 1, 3, 14),           // médiane 65,5 ; 16 membres, donc classé
            ligne('3', 99, null, null, 14),     // 14 membres : score sans rang
            ligne('4', 40, 2, 3, 15),           // ex æquo avec le groupe 1
            ligne('5', null, null, null, 0),
        ]);
    });
});
