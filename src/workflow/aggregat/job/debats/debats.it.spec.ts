import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// Débats : un par point de l'ordre du jour et par séance, sans
// interruptions ni présidence. Législature fictive 91.
const LEG = 91;
const A = 'PA_IT_DEB_A';
const VUES = ['agg_debats', 'agg_deputes_debats', 'agg_debats_orateurs', 'agg_debats_camps'];
// Statistiques de prise de parole : une seconde législature fictive.
const LEG_STATS = 93;

describe('vues des débats (integration)', () => {
    let pool: Pool;

    async function nettoyer() {
        for (const vue of VUES) await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${vue} CASCADE`);
        await pool.query(`DELETE FROM debats_comptes_rendus WHERE uid LIKE 'CR_IT_DEB%'`);
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid LIKE 'PA_IT_DEB%'`);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id LIKE 'PO_IT_DEB%'`);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id LIKE 'PO_IT_DEB%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid LIKE 'PA_IT_DEB%'`);
    }

    // Séance de la législature 90 rangée dans l'archive 91, comme la séance de février 2021 de l'archive 16.
    async function seanceDUneAutreLegislature() {
        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, seance_uid, date_seance, row_hash, legislature_snapshot, legislature)
             VALUES ('CR_IT_DEB_X', 'RUANR5L90S2000IDS1', '2000-03-01 09:00+01', 'it-deb-cr-x', $1, $1::int)`, [LEG]);
        await pool.query(
            `INSERT INTO debats_interventions (id, compte_rendu_uid, ordre, acteur_uid, orateurs_libelle, texte,
                                               row_hash, legislature_snapshot)
             VALUES ('IT_DEB_X', 'CR_IT_DEB_X', 1, $1, 'M. A', 'Texte', 'it-deb-i-x', $2)`, [A, LEG]);
        await pool.query(
            `INSERT INTO debats_interventions_orateurs (intervention_id, ordre, acteur_uid, row_hash, legislature_snapshot)
             VALUES ('IT_DEB_X', 1, $1, 'it-deb-o-x', $2)`, [A, LEG]);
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

    async function paroleSeance(n: number, acteur: string, texte: string, qualite: string | null = null, pointId: string | null = null) {
        const id = `IT_DEB_S${n}`;
        await pool.query(
            `INSERT INTO debats_interventions (id, compte_rendu_uid, ordre, acteur_uid, orateurs_libelle, texte, point_id,
                                               row_hash, legislature_snapshot)
             VALUES ($1, 'CR_IT_DEB_S', $2, $3::text, $3::text, $4, $5, $6, $7)`,
            [id, n, acteur, texte, pointId, `it-deb-s-${n}`, LEG_STATS]);
        await pool.query(
            `INSERT INTO debats_interventions_orateurs (intervention_id, ordre, acteur_uid, qualite, row_hash,
                                                        legislature_snapshot)
             VALUES ($1, 1, $2, $3, $4, $5)`,
            [id, acteur, qualite, `it-deb-so-${n}`, LEG_STATS]);
    }

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();
        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, date_seance, row_hash, legislature_snapshot, legislature)
             VALUES ('CR_IT_DEB_1', '2001-03-01 09:00+01', 'it-deb-cr', $1, $1::int)`, [LEG]);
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

        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, date_seance, row_hash, legislature_snapshot, legislature)
             VALUES ('CR_IT_DEB_S', '2002-03-01 09:00+01', 'it-deb-cr-s', $1, $1::int)`, [LEG_STATS]);
        await pool.query(
            `INSERT INTO debats_points (id, compte_rendu_uid, profondeur, ordre, valeur_pts_odj, code_grammaire, titre,
                                        row_hash, legislature_snapshot)
             VALUES ('IT_DEB_QG', 'CR_IT_DEB_S', 1, 0, '2', 'QG_1_1', 'Question', 'it-deb-qg', $1)`, [LEG_STATS]);
        // Deux paragraphes qui se suivent (une prise de parole), le ministre, le député, puis une question.
        await paroleSeance(1, 'PA_IT_DEB_DEPUTE', `${'mot '.repeat(100)}(Applaudissements sur quelques bancs.) !`);
        await paroleSeance(2, 'PA_IT_DEB_DEPUTE', 'mot '.repeat(50));
        await paroleSeance(3, 'PA_IT_DEB_MINISTRE', 'mot '.repeat(10), 'ministre délégué');
        await paroleSeance(4, 'PA_IT_DEB_DEPUTE', 'mot mot');
        await paroleSeance(5, 'PA_IT_DEB_DEPUTE', 'mot mot mot', null, 'IT_DEB_QG');
        await seanceDUneAutreLegislature();

        // Le député change de groupe un mois après la séance du 1er mars 2002.
        await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ('PA_IT_DEB_DEPUTE', 'it-deb-a', $1)`,
            [LEG_STATS]);
        for (const [groupe, code, debut, fin] of [
            ['PO_IT_DEB_AVANT', 'AVANT', '2002-01-01', '2002-03-31'],
            ['PO_IT_DEB_APRES', 'APRES', '2002-04-01', null],
        ]) {
            await pool.query(
                `INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`,
                [groupe, `it-deb-gp-${code}`, LEG_STATS]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code) VALUES ($1, $2, $3)`,
                [groupe, LEG_STATS, code]);
            await pool.query(
                `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, row_hash,
                                              legislature_snapshot)
                 VALUES ('PA_IT_DEB_DEPUTE', $1, $2, $3, $4, $5, $2)`,
                [groupe, LEG_STATS, debut, fin, `it-deb-ag-${code}`]);
        }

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

    it('compte les prises de parole, les mots hors didascalies de chaque camp', async () => {
        const rows = (await pool.query(
            `SELECT camp, nb_orateurs, nb_prises_de_parole, nb_mots
             FROM agg_debats_camps WHERE legislature = $1 AND scope_id = 'CR_IT_DEB_S-0' ORDER BY camp`, [LEG_STATS])).rows;
        expect(rows).toEqual([
            { camp: 'AVANT', nb_orateurs: 1, nb_prises_de_parole: 2, nb_mots: 152 },
            { camp: 'gouvernement', nb_orateurs: 1, nb_prises_de_parole: 1, nb_mots: 10 },
        ]);
    });

    it('donne les mêmes mesures pour la séance, la législature et chaque type de débat', async () => {
        const rows = (await pool.query(
            `SELECT scope_id, SUM(nb_mots)::int AS mots FROM agg_debats_orateurs
             WHERE legislature = $1 GROUP BY scope_id ORDER BY scope_id`, [LEG_STATS])).rows;
        expect(rows).toEqual([
            { scope_id: 'CR_IT_DEB_S', mots: 165 },
            { scope_id: 'CR_IT_DEB_S-0', mots: 162 },
            { scope_id: 'CR_IT_DEB_S-2', mots: 3 },
            { scope_id: 'legislature', mots: 165 },
            { scope_id: 'type:autre', mots: 162 },
            { scope_id: 'type:qag', mots: 3 },
        ]);
    });

    it('ne compte une séance d\'une autre législature que dans la sienne, une fois celle-ci importée', async () => {
        const legislatures = async (vue: string) => (await pool.query(
            `SELECT legislature FROM ${vue} WHERE debat_id = 'CR_IT_DEB_X-0'`)).rows.map((r) => r.legislature);
        expect(await legislatures('agg_debats')).toEqual([]);
        expect(await legislatures('agg_deputes_debats')).toEqual([]);

        await pool.query(
            `INSERT INTO debats_comptes_rendus (uid, row_hash, legislature_snapshot, legislature)
             VALUES ('CR_IT_DEB_90', 'it-deb-cr-90', 90, 90)`);
        for (const vue of VUES) await pool.query(`REFRESH MATERIALIZED VIEW ${vue}`);

        expect(await legislatures('agg_debats')).toEqual([90]);
        expect(await legislatures('agg_deputes_debats')).toEqual([90]);
    });
});
