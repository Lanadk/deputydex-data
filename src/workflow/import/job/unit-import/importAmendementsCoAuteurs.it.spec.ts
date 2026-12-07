import * as path from 'path';
import { Pool } from 'pg';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';

const SQL = path.resolve(__dirname, '../../../../sql');
const SCHEMA = path.join(SQL, 'schema', 'amendements.schema.sql');
const PROJECTION = path.join(SQL, 'scripts', 'amendements', 'projections', 'project_amendements_co_auteurs.sql');
const SYNC = path.join(SQL, 'scripts', 'amendements', 'sync', 'sync_snapshot_to_final.sql');
const DROP_SNAPSHOTS = path.join(SQL, 'scripts', 'amendements', 'cleanup', 'drop_snapshots_tables.sql');
const DROP_RAW = path.join(SQL, 'scripts', 'amendements', 'cleanup', 'drop_raw_tables.sql');

const AMENDEMENT = 'AM_IT_COAUT';

/** Ligne telle qu'écrite par AmendementExtractor (le row_hash change avec la législature d'archive). */
const coAuteur = (acteur_uid: string, legislature_snapshot: number) => ({
    amendement_uid: AMENDEMENT,
    acteur_uid,
    legislature_snapshot,
    row_hash: `${AMENDEMENT}-${acteur_uid}-${legislature_snapshot}`,
});

describe('import des co-auteurs d\'amendement : raw → snapshot → amendements_co_auteurs (integration)', () => {
    let pool: Pool;

    beforeAll(async () => {
        pool = createTestPool();
        await pool.query('DELETE FROM amendements_co_auteurs WHERE amendement_uid = $1', [AMENDEMENT]);
        await pool.query('DELETE FROM amendements WHERE uid = $1', [AMENDEMENT]);
    });

    afterAll(async () => {
        await pool.query('DELETE FROM amendements_co_auteurs WHERE amendement_uid = $1', [AMENDEMENT]);
        await pool.query('DELETE FROM amendements WHERE uid = $1', [AMENDEMENT]);
        await runSqlFile(pool, DROP_SNAPSHOTS);
        await runSqlFile(pool, DROP_RAW);
        await pool.end();
    });

    /** Une passe d'import : schéma, l'amendement en snapshot, les co-auteurs bruts projetés, puis synchro. */
    async function importer(lignes: Array<Record<string, unknown>>, legislature = 17) {
        await runSqlFile(pool, SCHEMA);
        await pool.query(
            `INSERT INTO amendements_snapshot (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`,
            [AMENDEMENT, `${AMENDEMENT}-${legislature}`, legislature],
        );
        for (const ligne of lignes) {
            await pool.query('INSERT INTO amendements_co_auteurs_raw (data) VALUES ($1)', [JSON.stringify(ligne)]);
        }
        await runSqlFile(pool, PROJECTION);
        await runSqlFile(pool, SYNC);
    }

    const lire = async () => (await pool.query(
        `SELECT acteur_uid, row_hash, legislature_snapshot FROM amendements_co_auteurs
         WHERE amendement_uid = $1 ORDER BY acteur_uid`, [AMENDEMENT])).rows;

    it('un co-auteur dont le row_hash change d\'un import à l\'autre reste une seule ligne, mise à jour', async () => {
        await importer([coAuteur('PA_IT_1', 16), coAuteur('PA_IT_2', 16)], 16);
        await importer([coAuteur('PA_IT_1', 17), coAuteur('PA_IT_2', 17)], 17);

        expect(await lire()).toEqual([
            { acteur_uid: 'PA_IT_1', row_hash: `${AMENDEMENT}-PA_IT_1-17`, legislature_snapshot: 17 },
            { acteur_uid: 'PA_IT_2', row_hash: `${AMENDEMENT}-PA_IT_2-17`, legislature_snapshot: 17 },
        ]);
    });

    it('rejouer le même import ne change rien', async () => {
        await importer([coAuteur('PA_IT_1', 17), coAuteur('PA_IT_2', 17)], 17);

        expect(await lire()).toHaveLength(2);
    });

    it('la base refuse un second couple (amendement, co-auteur), quel que soit son row_hash', async () => {
        await expect(pool.query(
            `INSERT INTO amendements_co_auteurs (amendement_uid, acteur_uid, row_hash, legislature_snapshot)
             VALUES ($1, 'PA_IT_1', 'un-autre-hash', 17)`, [AMENDEMENT],
        )).rejects.toThrow(/amendements_co_auteurs_amendement_uid_acteur_uid_key/);
    });
});
