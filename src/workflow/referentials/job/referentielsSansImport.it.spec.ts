import * as path from 'path';
import { Pool } from 'pg';
import { runSqlFile } from '../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../_common/infrastructure/db/test-helpers/testDbPool';

const scriptsDir = path.resolve(__dirname, '../../../sql/scripts');

// Le déploiement rejoue les référentiels avant l'import d'une nouvelle législature :
// les lignes dont la clé étrangère n'est pas encore en base doivent être ignorées.
describe('référentiels avant import d\'une législature (integration)', () => {
    let pool: Pool;

    beforeAll(() => {
        pool = createTestPool();
    });

    afterAll(async () => {
        await pool.end();
    });

    it.each([
        ['groups/referentials/ref_groupes.sql', `
            SELECT r.groupe_id FROM ref_groupes r
            LEFT JOIN groupes_parlementaires g ON g.id = r.groupe_id WHERE g.id IS NULL;`],
        ['acteurs/referentials/ref_acteurs_photos.sql', `
            SELECT r.acteur_uid FROM ref_acteurs_photos r
            LEFT JOIN acteurs a ON a.uid = r.acteur_uid WHERE a.uid IS NULL;`],
    ])('%s s\'applique sans les lignes référencées', async (fichier, orphelins) => {
        await runSqlFile(pool, path.join(scriptsDir, fichier));
        expect((await pool.query(orphelins)).rows).toEqual([]);
    });
});
