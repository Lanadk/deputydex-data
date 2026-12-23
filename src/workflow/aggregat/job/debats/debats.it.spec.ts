import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// Débats : un par point de l'ordre du jour et par séance, sans
// interruptions ni présidence. Législature fictive 91.
const LEG = 91;
const A = 'PA_IT_DEB_A';
const VUES = ['agg_debats', 'agg_deputes_debats'];

describe('vues des débats (integration)', () => {
    let pool: Pool;

    async function nettoyer() {
        for (const vue of VUES) await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${vue} CASCADE`);
        await pool.query(`DELETE FROM debats_comptes_rendus WHERE uid LIKE 'CR_IT_DEB%'`);
    }

    const point = (id: string, parent: string | null, ordre: number, code: string, titre: string) =>
        pool.query(
            `INSERT INTO debats_points (id, compte_rendu_uid, parent_id, profondeur, ordre, valeur_pts_odj,
                                        code_grammaire, titre, row_hash, legislature_snapshot)
             VALUES ($1, 'CR_IT_DEB_1', $2, $3, $4, '1', $5, $6, $7, $8)`,
            [id, parent, parent ? 2 : 1, ordre, code, titre, `it-deb-${id}`, LEG]);

    async function parole(n: number, pointId: string | null, code = 'PAROLE_GENERIQUE', role: string | null = null) {
        const id = `IT_DEB_${n}`;
        await pool.query(
            `INSERT INTO debats_interventions (id, compte_rendu_uid, point_id, ordre, acteur_uid, code_grammaire,
                                               role_debat, orateurs_libelle, texte, row_hash, legislature_snapshot)
             VALUES ($1, 'CR_IT_DEB_1', $2, $3, $4, $5, $6, 'M. A', 'Texte', $7, $8)`,
            [id, pointId, n, A, code, role, `it-deb-i-${n}`, LEG]);
        await pool.query(
            `INSERT INTO debats_interventions_orateurs (intervention_id, ordre, acteur_uid, row_hash, legislature_snapshot)
             VALUES ($1, 1, $2, $3, $4)`,
            [id, A, `it-deb-o-${n}`, LEG]);
    }

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();
        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, date_seance, row_hash, legislature_snapshot)
             VALUES ('CR_IT_DEB_1', '2001-03-01 09:00+01', 'it-deb-cr', $1)`, [LEG]);
        await point('IT_DEB_P0', null, 0, 'DISC_GENERALE_1', 'Discussion générale');
        await point('IT_DEB_P1', null, 1, 'TITRE_TEXTE_DISCUSSION', 'Budget');
        await point('IT_DEB_P2', 'IT_DEB_P0', 2, 'DISC_ARTICLES_3_1', 'Sous-point');

        await parole(1, 'IT_DEB_P2');
        await parole(2, 'IT_DEB_P1');
        await parole(3, 'IT_DEB_P1', 'INTERRUPTION_1_10');
        await parole(4, 'IT_DEB_P1', 'PAROLE_GENERIQUE', 'president');
        await parole(5, null);
        await parole(6, 'IT_DEB_P1');
        await pool.query(`UPDATE debats_interventions SET orateurs_libelle = 'Mme la présidente' WHERE id = 'IT_DEB_6'`);

        for (const vue of VUES) {
            await runSqlFile(pool, path.join(aggregationScriptsDir('debats'), `${vue}.sql`));
        }
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('réunit les points d\'un même ordre du jour sous le titre du texte, sans interruptions ni présidence', async () => {
        const rows = (await pool.query(
            `SELECT debat_id, titre, prises_de_parole
             FROM agg_deputes_debats WHERE legislature = $1 AND acteur_uid = $2 ORDER BY debat_id`, [LEG, A])).rows;
        expect(rows).toEqual([
            { debat_id: 'CR_IT_DEB_1-0', titre: null, prises_de_parole: 1 },
            { debat_id: 'CR_IT_DEB_1-1', titre: 'Budget', prises_de_parole: 2 },
        ]);
    });

    it('donne le même découpage pour toute la séance, avec le nombre d\'orateurs', async () => {
        const rows = (await pool.query(
            `SELECT debat_id, ordre, prises_de_parole, orateurs, principaux_orateurs
             FROM agg_debats WHERE legislature = $1 ORDER BY ordre`, [LEG])).rows;
        expect(rows).toEqual([
            { debat_id: 'CR_IT_DEB_1-1', ordre: 1, prises_de_parole: 2, orateurs: 1, principaux_orateurs: [A] },
            { debat_id: 'CR_IT_DEB_1-0', ordre: 5, prises_de_parole: 1, orateurs: 1, principaux_orateurs: [A] },
        ]);
    });
});
