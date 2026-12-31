import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../_common/infrastructure/db/test-helpers/testDbPool';

// Liens déduits : scrutin → amendement (titre) et point de débat → amendement
// (numéro). Législature fictive 92, deux textes débattus le même jour.
const LEG = 92;
const SQL = path.resolve(__dirname, '../../../sql/scripts/amendements/enrichment');
const A = 'PA_IT_LK_A';
const B = 'PA_IT_LK_B';
const CR = 'CR_IT_LK';

describe('enrichment amendements links (integration)', () => {
    let pool: Pool;

    async function clean() {
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'V_IT_LK_%'`);
        await pool.query(`DELETE FROM debats_comptes_rendus WHERE uid = $1`, [CR]);
        await pool.query(`DELETE FROM amendements WHERE uid LIKE 'AM_IT_LK_%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2)`, [A, B]);
    }

    const addAmendement = (id: string, numero: string, acteur: string | null, dateSort: string, type = 'Député', organe = 'AN', texte = 'T_IT_LK_1') =>
        pool.query(
            `INSERT INTO amendements (uid, legislature, numero_long, acteur_uid, type_auteur, organe_examen, date_sort, texte_leg_ref, row_hash, legislature_snapshot)
             VALUES ($1::text, $2::text, $3, $4, $5, $6, $7, $8, $1::text, $2::text::int)`,
            [`AM_IT_LK_${id}`, String(LEG), numero, acteur, type, organe, dateSort, texte]);

    const addScrutin = (id: string, titre: string) =>
        pool.query(
            `INSERT INTO scrutins (uid, legislature, date_scrutin, titre, row_hash, legislature_snapshot)
             VALUES ($1::text, $2::text, '2001-06-01', $3, $1::text, $2::text::int)`, [`V_IT_LK_${id}`, String(LEG), titre]);

    async function addPoint(id: string, amendement: string, speaker: string | null, sousAmendement: string | null = null) {
        await pool.query(
            `INSERT INTO debats_points (id, compte_rendu_uid, valeur_pts_odj, profondeur, legislature_snapshot, row_hash)
             VALUES ($1, $2, '1', 1, $3, $4)`, [`IT_LK_${id}`, CR, LEG, `it-lk-p-${id}`]);
        await pool.query(
            `INSERT INTO debats_interventions (id, compte_rendu_uid, point_id, acteur_uid, amendement, sous_amendement, legislature_snapshot, row_hash)
             VALUES ($1::text, $2, $1::text, $3, $4, $5, $6, $7)`,
            [`IT_LK_${id}`, CR, speaker, amendement, sousAmendement, LEG, `it-lk-i-${id}`]);
    }

    beforeAll(async () => {
        pool = createTestPool();
        await clean();
        for (const [uid, nom] of [[A, 'Mélin'], [B, 'Hamdane']]) {
            await pool.query(`INSERT INTO acteurs (uid, nom, row_hash, legislature_snapshot) VALUES ($1::text, $2, $1::text, $3)`, [uid, nom, LEG]);
        }
        await addAmendement('313', '313 (Rect)', A, '2001-06-01T16:00:00+02:00');
        // Même numéro, même jour, autre texte.
        await addAmendement('313B', '313', B, '2001-06-01T18:00:00+02:00');
        // Séance de nuit : sort rendu le lendemain.
        await addAmendement('20', 'II-20', B, '2001-06-02T00:40:00+02:00');
        await addAmendement('7', '7', null, '2001-06-01T16:00:00+02:00', 'Gouvernement');
        // Examiné en commission : jamais l'objet d'un scrutin public ni d'un débat en séance.
        await addAmendement('CL8', 'CL8', A, '2001-06-01T10:00:00+02:00', 'Député', 'CION_LOIS');

        // Autre texte du jour, où l'on n'a rien dit : le n° 99 cité dans ce débat n'est pas le sien.
        await addAmendement('99', '99', B, '2001-06-01T18:00:00+02:00', 'Député', 'AN', 'T_IT_LK_2');

        await addScrutin('nom', "l'amendement n° 313 de Mme Mélin et les amendements identiques suivants à l'article 14 (nouvelle lecture).");
        await addScrutin('nuit', 'le sous-amendement n° 20 de Mme Hamdane après l’article 3.');
        await addScrutin('gouv', "l'amendement n° 7 rectifié du Gouvernement à l'article 10.");
        await addScrutin('inconnu', "l'amendement n° 313 de M. Personne à l'article 14.");
        await addScrutin('commission', "l'amendement n° 8 de Mme Mélin à l'article 2.");
        await addScrutin('ensemble', "l'ensemble du projet de loi.");

        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, date_seance, legislature, legislature_snapshot, row_hash)
             VALUES ($1, '2001-06-01T15:00:00', $2, $2, 'it-lk-cr')`, [CR, LEG]);
        await addPoint('auteur', '313', A);
        await addPoint('muet', '313', null);
        await addPoint('deux', '7 et 20', null);
        await addPoint('sous', '313', null, '20');
        await addPoint('autre', '99', A);

        // Deux passes : le job est rejoué à chaque import.
        for (let pass = 0; pass < 2; pass++) {
            await runSqlFile(pool, path.join(SQL, 'scrutins_amendements.sql'));
            await runSqlFile(pool, path.join(SQL, 'debats_points_amendements.sql'));
        }
    });

    afterAll(async () => {
        await clean();
        await pool.end();
    });

    it('links a scrutin by number, day and author, and leaves the others without link', async () => {
        const { rows } = await pool.query(
            `SELECT scrutin_uid, amendement_uid FROM scrutins_amendements WHERE scrutin_uid LIKE 'V_IT_LK_%' ORDER BY 1`);
        expect(rows).toEqual([
            { scrutin_uid: 'V_IT_LK_gouv', amendement_uid: 'AM_IT_LK_7' },
            { scrutin_uid: 'V_IT_LK_nom', amendement_uid: 'AM_IT_LK_313' },
            { scrutin_uid: 'V_IT_LK_nuit', amendement_uid: 'AM_IT_LK_20' },
        ]);
    });

    it('links a point to each cited amendement, using the speaker when the number is shared', async () => {
        const { rows } = await pool.query(
            `SELECT point_id, amendement_uid FROM debats_points_amendements WHERE point_id LIKE 'IT_LK_%' ORDER BY 1, 2`);
        expect(rows).toEqual([
            { point_id: 'IT_LK_auteur', amendement_uid: 'AM_IT_LK_313' },
            { point_id: 'IT_LK_deux', amendement_uid: 'AM_IT_LK_20' },
            { point_id: 'IT_LK_deux', amendement_uid: 'AM_IT_LK_7' },
            { point_id: 'IT_LK_sous', amendement_uid: 'AM_IT_LK_20' },
        ]);
    });
});
