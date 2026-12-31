import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';
import { VIEWS } from './aggregation-oneshot';

// Issues et auteurs des amendements, co-signatures d'un groupe à l'autre.
// Législature fictive 93.
const LEG = 93;
const A = 'PA_IT_AM_A';
const B = 'PA_IT_AM_B';
const G1 = 'PO_IT_AM_1';
const G2 = 'PO_IT_AM_2';

describe('vues des amendements (integration)', () => {
    let pool: Pool;

    async function nettoyer() {
        for (const vue of VIEWS) await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${vue} CASCADE`);
        await pool.query(`DELETE FROM amendements_co_auteurs WHERE amendement_uid LIKE 'AM_IT_%'`);
        await pool.query(`DELETE FROM amendements WHERE uid LIKE 'AM_IT_%'`);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_AM_%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2)`, [A, B]);
    }

    const amendement = (n: number, type: string, acteur: string | null, sort: string | null, etat: string) =>
        pool.query(
            `INSERT INTO amendements (uid, type_auteur, acteur_uid, groupe_politique_ref, sort, etat_libelle,
                                      date_depot, row_hash, legislature_snapshot, legislature)
             VALUES ($1, $2, $3, $4, $5, $6, '2025-03-01', $7, $8, $8::int)`,
            [`AM_IT_${n}`, type, acteur, acteur ? G1 : null, sort, etat, `it-am-${n}`, LEG]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const uid of [A, B]) {
            await pool.query(`INSERT INTO acteurs (uid, prenom, nom, row_hash, legislature_snapshot)
                 VALUES ($1, 'Test', 'Amendement', $2, $3)`, [uid, `it-am-${uid}`, LEG]);
        }
        await pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, preseance, nomin_principale,
                                  code_qualite, lib_qualite, lib_qualite_sex, organe_uid, row_hash, legislature_snapshot)
             VALUES ('PM_IT_AM_1', $1, $2, 'GP', '2024-07-01', 1, 1, 'Membre', 'Membre', 'Membre', $3, 'it-am-m1', $2)`,
            [B, LEG, G2]);

        await amendement(1, 'Député', A, 'Adopté', 'Discuté');
        await amendement(2, 'Député', A, 'Rejeté', 'Discuté');
        await amendement(3, 'Député', A, null, 'Irrecevable 40');
        await amendement(4, 'Député', A, null, 'A discuter');
        await amendement(5, 'Rapporteur', A, 'Adopté', 'Discuté');
        await amendement(6, 'Gouvernement', null, null, 'Retiré');
        await amendement(7, 'Député', A, null, 'effacé');
        await pool.query(
            `UPDATE amendements SET division_type = 'ARTICLE', division_titre = 'ARTICLE PREMIER',
                    division_avant_apres = CASE uid WHEN 'AM_IT_1' THEN 'A' ELSE 'Après' END
             WHERE uid IN ('AM_IT_1', 'AM_IT_2')`);
        await pool.query(
            `INSERT INTO amendements_co_auteurs (amendement_uid, acteur_uid, row_hash, legislature_snapshot)
             VALUES ('AM_IT_1', $1, 'it-am-co', $2)`,
            [B, LEG]);

        for (const vue of VIEWS) await runSqlFile(pool, path.join(aggregationScriptsDir('amendements'), `${vue}.sql`));
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('classe chaque amendement selon son issue, effacés exclus', async () => {
        const rows = (await pool.query(
            `SELECT nb_deposes, nb_adoptes, nb_rejetes, nb_retires, nb_irrecevables, nb_en_cours, taux_adoption,
                    nb_par_deputes, nb_par_rapporteurs, nb_par_gouvernement,
                    taux_adoption_deputes, taux_adoption_rapporteurs, taux_adoption_gouvernement
             FROM agg_assemblee_amendements WHERE legislature = $1`, [LEG])).rows;
        expect(rows).toEqual([{
            nb_deposes: 6, nb_adoptes: 2, nb_rejetes: 1, nb_retires: 1, nb_irrecevables: 1, nb_en_cours: 1,
            taux_adoption: 40, nb_par_deputes: 4, nb_par_rapporteurs: 1, nb_par_gouvernement: 1,
            taux_adoption_deputes: 33.3, taux_adoption_rapporteurs: 100, taux_adoption_gouvernement: 0,
        }]);
    });

    it('sépare les amendements déposés en son nom de ceux déposés comme rapporteur', async () => {
        const groupes = (await pool.query(
            `SELECT groupe_uid, en_rapporteur, nb_deposes, nb_adoptes, taux_adoption FROM agg_groupes_amendements
             WHERE legislature = $1 ORDER BY en_rapporteur`, [LEG])).rows;
        expect(groupes).toEqual([
            { groupe_uid: G1, en_rapporteur: false, nb_deposes: 4, nb_adoptes: 1, taux_adoption: 33.3 },
            { groupe_uid: G1, en_rapporteur: true, nb_deposes: 1, nb_adoptes: 1, taux_adoption: 100 },
        ]);

        const deputes = (await pool.query(
            `SELECT acteur_uid, groupe_uid, nb_deposes FROM agg_deputes_amendements
             WHERE legislature = $1 AND NOT en_rapporteur`, [LEG])).rows;
        expect(deputes).toEqual([{ acteur_uid: A, groupe_uid: G1, nb_deposes: 4 }]);
    });

    it('liste chaque amendement non effacé avec son auteur et son issue', async () => {
        const rows = (await pool.query(
            `SELECT uid, issue, instance, auteur, article, est_sous_amendement, a_credits FROM mv_amendements_liste
             WHERE legislature = $1 ORDER BY uid`, [LEG])).rows;
        expect(rows.map(r => r.uid)).toEqual(['AM_IT_1', 'AM_IT_2', 'AM_IT_3', 'AM_IT_4', 'AM_IT_5', 'AM_IT_6']);
        expect(rows[0]).toEqual({
            uid: 'AM_IT_1', issue: 'adopte', instance: 'commission', auteur: 'Test Amendement', article: 'Article premier',
            est_sous_amendement: false, a_credits: false,
        });
        expect(rows[1].article).toBe("Après l'article premier");
        expect(rows[5]).toMatchObject({ issue: 'retire', auteur: null });
    });

    it('relève les co-signatures venues d\'un autre groupe', async () => {
        const rows = (await pool.query(
            `SELECT groupe_uid, cosignataire_groupe_uid, nb_amendements, part
             FROM agg_groupes_amendements_cosignatures WHERE legislature = $1`, [LEG])).rows;
        expect(rows).toEqual([{ groupe_uid: G1, cosignataire_groupe_uid: G2, nb_amendements: 1, part: 25 }]);
    });
});
