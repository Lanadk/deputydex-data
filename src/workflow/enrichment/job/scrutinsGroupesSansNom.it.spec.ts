import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../_common/infrastructure/db/test-helpers/testDbPool';

// scrutins/enrichment/scrutins_groupes_sans_nom.sql : groupes publiés sous PO0,
// retrouvés d'après l'appartenance de chaque votant ce jour-là. Législature fictive 94.
const LEG = 94;
const SQL = path.resolve(__dirname, '../../../sql/scripts/scrutins/enrichment/scrutins_groupes_sans_nom.sql');
const S = 'V_IT_SN_1';
const A = 'PO_IT_SN_A';
const B = 'PO_IT_SN_B';
const C = 'PO_IT_SN_C';
const D = [1, 2, 3, 4, 5].map(n => `PA_IT_SN_${n}`);

describe('enrichment scrutins_groupes_sans_nom (integration)', () => {
    let pool: Pool;
    let po0Ajoute = false;
    const h = (s: string) => `it-sn-${s}`;

    async function nettoyer() {
        await pool.query(`DELETE FROM scrutins WHERE uid = $1`, [S]);
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid = ANY($1)`, [D]);
        await pool.query(`DELETE FROM acteurs WHERE uid = ANY($1)`, [D]);
        await pool.query(`DELETE FROM deputes WHERE id = ANY($1)`, [D]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id = ANY($1)`, [[A, B, C]]);
    }

    const membre = (acteur: string | undefined, groupe: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $3)`, [acteur, groupe, LEG, debut, fin, h(`${acteur}${groupe}`)]);

    // Ce que l'import écrit à chaque passage.
    const publierPo0 = async () => {
        await pool.query(
            `INSERT INTO scrutins_groupes (scrutin_uid, groupe_id, groupe_legislature, nombre_membres, position_majoritaire, row_hash, legislature_snapshot)
             VALUES ($1, 'PO0', $2, 9, 'pour', $3, $2)`, [S, LEG, h('g-po0')]);
        await pool.query(
            `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, non_votants, non_votants_volontaires, row_hash, legislature_snapshot)
             VALUES ($1, 'PO0', $2, 0, 1, 0, 0, 0, $3, $2)`, [S, LEG, h('a-po0')]);
    };

    const decomptes = async () => (await pool.query(
        `SELECT g.groupe_id, g.nombre_membres AS membres, a.pour, a.contre, a.abstentions
         FROM scrutins_groupes g JOIN scrutins_groupes_agregats a USING (scrutin_uid, groupe_id)
         WHERE g.scrutin_uid = $1 ORDER BY g.groupe_id`, [S])).rows;

    const attendus = [
        { groupe_id: A, membres: 2, pour: 2, contre: 0, abstentions: 0 },
        { groupe_id: B, membres: 1, pour: 0, contre: 1, abstentions: 0 },
        { groupe_id: C, membres: 40, pour: 1, contre: 0, abstentions: 0 },
    ];

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();
        const { rowCount } = await pool.query(
            `INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ('PO0', $1, $2)
             ON CONFLICT (id) DO NOTHING`, [h('PO0'), LEG]);
        po0Ajoute = rowCount === 1;
        for (const g of [A, B, C]) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [g, h(g), LEG]);
        }
        for (const d of D) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
        }
        await membre(D[0], A, '2001-01-01', null);
        // Passé de B à A avant le scrutin, puis parti après.
        await membre(D[1], B, '2001-01-01', '2001-02-28');
        await membre(D[1], A, '2001-03-01', '2001-12-31');
        await membre(D[2], B, '2001-01-01', null);
        await membre(D[3], C, '2001-01-01', null);
        // Entré après le scrutin : ne compte pas dans l'effectif du jour.
        await membre(D[4], B, '2001-09-01', null);

        await pool.query(
            `INSERT INTO scrutins (uid, numero, legislature, date_scrutin, titre, type_scrutin_code, row_hash, legislature_snapshot)
             VALUES ($1, '1', $2, '2001-06-01', 'Scrutin', 'SPO', $3, $4)`, [S, String(LEG), h('s'), LEG]);
        const vote = (d: string | undefined, groupe: string, position: string) => pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, groupe_id, groupe_legislature, position, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $4)`, [S, d, groupe, LEG, position, h(`v${d}`)]);
        await vote(D[0], 'PO0', 'pour');
        await vote(D[1], 'PO0', 'pour');
        await vote(D[2], 'PO0', 'contre');
        await vote(D[3], C, 'pour');
        // Groupe publié sous son nom : ses chiffres sont ceux de la source.
        await pool.query(
            `INSERT INTO scrutins_groupes (scrutin_uid, groupe_id, groupe_legislature, nombre_membres, position_majoritaire, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 40, 'pour', $4, $3)`, [S, C, LEG, h('g-c')]);
        await pool.query(
            `INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions, non_votants, non_votants_volontaires, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 1, 0, 0, 0, 0, $4, $3)`, [S, C, LEG, h('a-c')]);
        await publierPo0();
        await runSqlFile(pool, SQL);
    });

    afterAll(async () => {
        await nettoyer();
        if (po0Ajoute) await pool.query(`DELETE FROM groupes_parlementaires WHERE id = 'PO0'`);
        await pool.end();
    });

    it('range chaque votant dans son groupe du jour, sans changer son row_hash', async () => {
        const { rows } = await pool.query(
            `SELECT depute_id, groupe_id, row_hash FROM votes_deputes WHERE scrutin_uid = $1 ORDER BY depute_id`, [S]);
        expect(rows).toEqual([[0, A], [1, A], [2, B], [3, C]].map(([n, groupe_id]) => {
            const depute_id = D[Number(n)];
            return { depute_id, groupe_id, row_hash: h(`v${depute_id}`) };
        }));
    });

    it('refait les décomptes des groupes manquants et garde ceux de la source', async () => {
        expect(await decomptes()).toEqual(attendus);
    });

    it('redonne le même résultat après un nouvel import, qui remet PO0 et retire les groupes ajoutés', async () => {
        for (const table of ['scrutins_groupes', 'scrutins_groupes_agregats']) {
            await pool.query(`DELETE FROM ${table} WHERE scrutin_uid = $1 AND groupe_id = ANY($2)`, [S, [A, B]]);
        }
        await publierPo0();
        await runSqlFile(pool, SQL);
        await runSqlFile(pool, SQL);
        expect(await decomptes()).toEqual(attendus);
    });
});