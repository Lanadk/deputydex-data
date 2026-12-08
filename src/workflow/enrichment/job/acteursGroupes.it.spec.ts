import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../_common/infrastructure/db/test-helpers/testDbPool';

// acteurs/enrichment/acteurs_groupes.sql : mandats GP → acteurs_groupes, une ligne
// par (député, groupe, date d'entrée). Législature fictive 93.
const LEG = 93;
const SQL = path.resolve(__dirname, '../../../sql/scripts/acteurs/enrichment/acteurs_groupes.sql');
const PRESIDENT = 'PA_IT_AG_1';
const ANCIEN_PRESIDENT = 'PA_IT_AG_2';
const G = 'PO_IT_AG_G';

describe('enrichment acteurs_groupes (integration)', () => {
    let pool: Pool;
    let paramAjoute = false;
    const h = (s: string) => `it-ag-${s}`;

    async function nettoyer() {
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid IN ($1, $2)`, [PRESIDENT, ANCIEN_PRESIDENT]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_AG%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2)`, [PRESIDENT, ANCIEN_PRESIDENT]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id = $1`, [G]);
    }

    const mandatGp = (uid: string, acteur: string, qualite: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, 'GP', $4, $5, $4, 0, 0, $6, $6, $6, $7, $8, $3)`,
            [uid, acteur, LEG, debut, fin, qualite, G, h(uid)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();
        const { rowCount } = await pool.query(
            `INSERT INTO param_legislatures (number, start_date) SELECT $1, '2001-01-01'
             WHERE NOT EXISTS (SELECT 1 FROM param_legislatures WHERE number = $1)`, [LEG]);
        paramAjoute = rowCount === 1;

        await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [G, h(G), LEG]);
        for (const a of [PRESIDENT, ANCIEN_PRESIDENT]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [a, h(a), LEG]);
        }
        // Président du groupe toujours membre : présidence close, appartenance en cours.
        await mandatGp('PM_IT_AG_1_PRES', PRESIDENT, 'Président', '2001-01-10', '2001-06-30');
        await mandatGp('PM_IT_AG_1_MEMB', PRESIDENT, 'Membre', '2001-01-10', null);
        // Ancien président parti du groupe plus tard : les deux sont closes, la plus tardive compte.
        await mandatGp('PM_IT_AG_2_PRES', ANCIEN_PRESIDENT, 'Président', '2001-01-10', '2001-03-31');
        await mandatGp('PM_IT_AG_2_MEMB', ANCIEN_PRESIDENT, 'Membre', '2001-01-10', '2001-09-30');

        await runSqlFile(pool, SQL);
    });

    afterAll(async () => {
        await nettoyer();
        if (paramAjoute) await pool.query(`DELETE FROM param_legislatures WHERE number = $1`, [LEG]);
        await pool.end();
    });

    it("deux mandats GP de même date d'entrée (Président + Membre) : l'appartenance la plus longue", async () => {
        const rows = (await pool.query(
            `SELECT acteur_uid, to_char(date_debut, 'YYYY-MM-DD') AS debut, to_char(date_fin, 'YYYY-MM-DD') AS fin
             FROM acteurs_groupes WHERE acteur_uid IN ($1, $2) ORDER BY acteur_uid`, [PRESIDENT, ANCIEN_PRESIDENT])).rows;
        expect(rows).toEqual([
            { acteur_uid: PRESIDENT, debut: '2001-01-10', fin: null },
            { acteur_uid: ANCIEN_PRESIDENT, debut: '2001-01-10', fin: '2001-09-30' },
        ]);
    });
});
