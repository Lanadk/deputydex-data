import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';
import { VIEWS } from './aggregation-oneshot';

// Rattachement des scrutins et des débats à leur dossier. Législature fictive 94.
const LEG = 94;
const RURAL = 'DLR_IT_DOS_RURAL';
const FOREST = 'DLR_IT_DOS_FORET';
const SEANCE = 'RUANR5L94S2001IDS1';
const CR = 'CR_IT_DOS_1';
// Vues lues par celles du dossier, recréées sur la base de test.
const SOURCES: [string, string][] = [
    ['debats', 'agg_debats'],
    ['amendements', 'mv_amendements_issues'],
    ['amendements', 'mv_amendements_liste'],
];

describe('vues des dossiers (integration)', () => {
    let pool: Pool;

    async function clean() {
        for (const view of [...VIEWS, 'mv_amendements_liste', 'mv_amendements_issues', 'agg_debats'])
            await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${view} CASCADE`);
        for (const sql of [
            `DELETE FROM scrutins WHERE uid LIKE 'VT_IT_DOS%'`,
            `DELETE FROM amendements WHERE uid LIKE 'AM_IT_DOS%'`,
            `DELETE FROM debats_comptes_rendus WHERE uid = '${CR}'`,
            `DELETE FROM acte_vote WHERE acte_uid LIKE 'ACT_IT_DOS%'`,
            `DELETE FROM acte_reunion WHERE acte_uid LIKE 'ACT_IT_DOS%'`,
            `DELETE FROM acte_legislatif WHERE uid LIKE 'ACT_IT_DOS%'`,
            `DELETE FROM documents_parlementaires WHERE uid LIKE 'DOC_IT_DOS%'`,
            `DELETE FROM dossier_parlementaire WHERE uid LIKE 'DLR_IT_DOS%'`,
        ]) await pool.query(sql);
    }

    async function dossier(uid: string, titre: string, texte: string) {
        await pool.query(`INSERT INTO dossier_parlementaire (uid, legislature, titre, row_hash, legislature_snapshot)
            VALUES ($1::text, $2::int, $3, 'it-dos-' || $1::text, $2::int)`, [uid, LEG, titre]);
        await pool.query(`INSERT INTO documents_parlementaires (uid, dossier_ref, titre_principal, row_hash, legislature_snapshot)
            VALUES (replace($1::text, 'DLR', 'DOC'), $1::text, $2, 'it-dos-doc-' || $1::text, $3)`, [uid, texte, LEG]);
        await pool.query(`INSERT INTO acte_legislatif (uid, dossier_uid, type_acte, code_acte, row_hash, legislature_snapshot)
            VALUES (replace($1::text, 'DLR', 'ACT'), $1::text, 'x', 'AN1-DEBATS-SEANCE', 'it-dos-act-' || $1::text, $2)`, [uid, LEG]);
        await pool.query(`INSERT INTO acte_reunion (acte_uid, reunion_ref, row_hash, legislature_snapshot)
            VALUES (replace($1::text, 'DLR', 'ACT'), $2, 'it-dos-reu-' || $1::text, $3)`, [uid, SEANCE, LEG]);
    }

    const scrutin = (n: number, titre: string) => pool.query(
        `INSERT INTO scrutins (uid, numero, legislature, date_scrutin, titre, row_hash, legislature_snapshot)
         VALUES ('VT_IT_DOS_' || $1::text, $1::text, $3::text, '2001-03-01', $2, 'it-dos-vt-' || $1::text, $3::int)`, [n, titre, LEG]);

    async function debat(point: string, titre: string) {
        await pool.query(`INSERT INTO debats_points (id, compte_rendu_uid, profondeur, ordre, valeur_pts_odj, titre, row_hash, legislature_snapshot)
            VALUES ('IT_DOS_P' || $1::text, $2, 1, $1::int, $1::text, $3, 'it-dos-p' || $1::text, $4)`, [point, CR, titre, LEG]);
        await pool.query(`INSERT INTO debats_interventions (id, compte_rendu_uid, point_id, ordre, orateurs_libelle, texte, row_hash, legislature_snapshot)
            VALUES ('IT_DOS_I' || $1::text, $2, 'IT_DOS_P' || $1::text, $1::int, 'M. A', 'Texte', 'it-dos-i' || $1::text, $3)`, [point, CR, LEG]);
    }

    beforeAll(async () => {
        pool = createTestPool();
        await clean();
        await pool.query(`INSERT INTO debats_comptes_rendus (uid, seance_uid, date_seance, row_hash, legislature_snapshot, legislature)
            VALUES ($1, $2, '2001-03-01 09:00+01', 'it-dos-cr', $3, $3::int)`, [CR, SEANCE, LEG]);
        await dossier(RURAL, 'Maintenir les pharmacies rurales', "proposition de loi visant à maintenir les pharmacies d'officine rurales");
        await dossier(FOREST, 'Protection des forêts', 'proposition de loi relative à la protection des forêts communales');

        await scrutin(1, "l'ensemble de la proposition de loi.");
        await pool.query(`INSERT INTO acte_vote (acte_uid, vote_ref, row_hash, legislature_snapshot)
            VALUES ('ACT_IT_DOS_RURAL', 'VT_IT_DOS_1', 'it-dos-av', $1)`, [LEG]);
        await scrutin(2, "l'amendement n° 1 de M. A.");
        await pool.query(`INSERT INTO amendements (uid, type_auteur, texte_leg_ref, etat_libelle, row_hash, legislature_snapshot, legislature)
            VALUES ('AM_IT_DOS_1', 'Député', 'DOC_IT_DOS_FORET', 'Discuté', 'it-dos-am', $1, $1::int)`, [LEG]);
        await pool.query(`INSERT INTO scrutins_amendements (scrutin_uid, amendement_uid) VALUES ('VT_IT_DOS_2', 'AM_IT_DOS_1')`);
        await scrutin(3, "l'article 2 de la proposition de loi visant à maintenir les pharmacies d’officine rurales (première lecture).");
        await scrutin(4, 'la demande de suspension de séance.');

        await debat('1', 'Pharmacies rurales');
        await debat('2', 'Questions au Gouvernement');
        await debat('3', 'Suite de la discussion');
        await pool.query(`INSERT INTO debats_points_amendements (point_id, amendement_uid) VALUES ('IT_DOS_P3', 'AM_IT_DOS_1')`);

        for (const [domain, view] of [...SOURCES, ...VIEWS.map((view): [string, string] => ['dossiers', view])])
            await runSqlFile(pool, path.join(aggregationScriptsDir(domain), `${view}.sql`));
    });

    afterAll(async () => {
        await clean();
        await pool.end();
    });

    it("relie un scrutin par l'étape, par l'amendement, puis par le titre du texte", async () => {
        const { rows } = await pool.query(`SELECT scrutin_uid, dossier_uid, vote_final FROM mv_dossiers_scrutins
            WHERE scrutin_uid LIKE 'VT_IT_DOS%' ORDER BY scrutin_uid`);
        expect(rows).toEqual([
            { scrutin_uid: 'VT_IT_DOS_1', dossier_uid: RURAL, vote_final: true },
            { scrutin_uid: 'VT_IT_DOS_2', dossier_uid: FOREST, vote_final: false },
            { scrutin_uid: 'VT_IT_DOS_3', dossier_uid: RURAL, vote_final: false },
        ]);
    });

    it('relie un débat par ses amendements, sinon par son titre, jamais les questions au Gouvernement', async () => {
        const { rows } = await pool.query(`SELECT debat_id, dossier_uid FROM mv_dossiers_debats WHERE debat_id LIKE '${CR}%' ORDER BY 1`);
        expect(rows).toEqual([
            { debat_id: `${CR}-1`, dossier_uid: RURAL },
            { debat_id: `${CR}-3`, dossier_uid: FOREST },
        ]);
    });
});
