import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';
import { VIEWS } from './aggregation-oneshot';

// Questions par député : volumes par type, puis thèmes classés (rubrique).
// Législature fictive 92.
const LEG = 92;
const A = 'PA_IT_QU_A';
const B = 'PA_IT_QU_B';

describe('vues des questions (integration)', () => {
    let pool: Pool;

    async function nettoyer() {
        for (const vue of VIEWS) await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${vue} CASCADE`);
        await pool.query(`DELETE FROM questions WHERE uid LIKE 'QU_IT_%'`);
    }

    const question = (n: number, acteur: string, type: string, rubrique: string | null) =>
        pool.query(
            `INSERT INTO questions (uid, type_question, acteur_uid, rubrique, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [`QU_IT_${n}`, type, acteur, rubrique, `it-qu-${n}`, LEG]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        await question(1, A, 'QE', 'santé');
        await question(2, A, 'QE', 'santé');
        await question(3, A, 'QG', 'outre-mer');
        await question(4, A, 'QOSD', 'agriculture');
        await question(5, A, 'QG', null);
        await question(6, B, 'QE', 'santé');

        const suivi = (n: number, ministere: string, depot: string, reponse: string | null, cloture: string | null) =>
            pool.query(
                `UPDATE questions SET ministere_abrege = $2, date_question = $3, date_reponse = $4, code_cloture = $5
                 WHERE uid = $1`,
                [`QU_IT_${n}`, ministere, depot, reponse, cloture]);
        await suivi(1, 'Intérieur', '2025-01-01', '2025-02-15', 'REP_PUB');
        await suivi(2, 'Intérieur', '2025-01-01', null, null);
        await suivi(6, 'Justice', '2025-06-01', null, 'FM');

        for (const vue of VIEWS) await runSqlFile(pool, path.join(aggregationScriptsDir('questions'), `${vue}.sql`));
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('compte les questions de chaque député par type, rubrique absente comprise', async () => {
        const rows = (await pool.query(
            `SELECT acteur_uid, nb_questions, nb_qg, nb_qosd, nb_qe, nb_repondues
             FROM agg_deputes_questions WHERE legislature = $1 ORDER BY acteur_uid`, [LEG])).rows;
        expect(rows).toEqual([
            { acteur_uid: A, nb_questions: 5, nb_qg: 2, nb_qosd: 1, nb_qe: 2, nb_repondues: 1 },
            { acteur_uid: B, nb_questions: 1, nb_qg: 0, nb_qosd: 0, nb_qe: 1, nb_repondues: 0 },
        ]);
    });

    it('totalise l\'Assemblée : volumes, auteurs et rang des thèmes', async () => {
        const total = (await pool.query(
            `SELECT nb_questions, nb_qg, nb_qosd, nb_qe, nb_auteurs FROM agg_assemblee_questions WHERE legislature = $1`, [LEG])).rows;
        expect(total).toEqual([{ nb_questions: 6, nb_qg: 2, nb_qosd: 1, nb_qe: 3, nb_auteurs: 2 }]);
        const themes = (await pool.query(
            `SELECT theme, nb_questions, rang FROM agg_assemblee_questions_themes WHERE legislature = $1 ORDER BY rang`, [LEG])).rows;
        expect(themes).toEqual([
            { theme: 'santé', nb_questions: 3, rang: 1 },
            { theme: 'agriculture', nb_questions: 1, rang: 2 },
            { theme: 'outre-mer', nb_questions: 1, rang: 3 },
        ]);
    });

    it('réunit les questions et les réponses par groupe, mots des questions écrites seules', async () => {
        await pool.query(
            `UPDATE questions SET texte_question = '<p>L&#8217;école est-elle prête ?</p>',
                                  texte_reponse = '<p>Oui, &#8230; l&#8217;&#339;uvre est prête.</p>'
             WHERE uid = 'QU_IT_1'`);
        await pool.query(`REFRESH MATERIALIZED VIEW agg_groupes_questions`);
        const rows = (await pool.query(
            `SELECT groupe_code, nb_auteurs, nb_questions, nb_repondues, nb_qe_repondues,
                    nb_mots_questions_ecrites, nb_mots_reponses_ecrites
             FROM agg_groupes_questions WHERE legislature = $1`, [LEG])).rows;
        // « L'école est-elle prête » : 3 mots ; « Oui, l'xuvre est prête. » : 4 mots.
        expect(rows).toEqual([{
            groupe_code: 'autres', nb_auteurs: 2, nb_questions: 6, nb_repondues: 1, nb_qe_repondues: 1,
            nb_mots_questions_ecrites: 3, nb_mots_reponses_ecrites: 4,
        }]);
    });

    it('répartit les questions écrites entre répondues, en attente et closes, avec leurs délais', async () => {
        const rows = (await pool.query(
            `SELECT nb_qe, nb_repondues, nb_en_attente, nb_closes, nb_attente_2_mois, delai_median_jours,
                    nb_delai_1_mois, nb_delai_2_mois, nb_delai_4_mois
             FROM agg_assemblee_questions_reponses WHERE legislature = $1`, [LEG])).rows;
        expect(rows).toEqual([{
            nb_qe: 3, nb_repondues: 1, nb_en_attente: 1, nb_closes: 1, nb_attente_2_mois: 1, delai_median_jours: 45,
            nb_delai_1_mois: 0, nb_delai_2_mois: 1, nb_delai_4_mois: 0,
        }]);
    });

    it('compte les réponses de chaque ministère interrogé', async () => {
        const rows = (await pool.query(
            `SELECT ministere, nb_questions, nb_repondues, taux_reponse, delai_median_jours
             FROM agg_assemblee_questions_ministeres WHERE legislature = $1 ORDER BY ministere`, [LEG])).rows;
        expect(rows).toEqual([
            { ministere: 'Intérieur', nb_questions: 2, nb_repondues: 1, taux_reponse: 50, delai_median_jours: 45 },
            { ministere: 'Justice', nb_questions: 1, nb_repondues: 0, taux_reponse: 0, delai_median_jours: null },
        ]);
    });

    it('classe les thèmes du député, ex æquo par ordre alphabétique', async () => {
        const rows = (await pool.query(
            `SELECT theme, nb_questions, rang FROM agg_deputes_questions_themes
             WHERE legislature = $1 AND acteur_uid = $2 ORDER BY rang`, [LEG, A])).rows;
        expect(rows).toEqual([
            { theme: 'santé', nb_questions: 2, rang: 1 },
            { theme: 'agriculture', nb_questions: 1, rang: 2 },
            { theme: 'outre-mer', nb_questions: 1, rang: 3 },
        ]);
    });
});