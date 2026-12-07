import { Pool } from 'pg';
import { createTestPool } from '../../_common/infrastructure/db/test-helpers/testDbPool';
import { VIEW_REGISTRY } from '../registry';
import { contractViolations, readViewColumns, ViewColumns, withFreshViews } from './frontContract';
import contract from './front-views.contract.json';

// deputydex-data#60 : les vues lues par le front, recréées depuis leur .sql
// actuel, doivent avoir les colonnes et les types que le front attend.
describe('contrat de données avec le front (integration)', () => {
    let pool: Pool;

    beforeAll(() => {
        pool = createTestPool();
    });

    afterAll(async () => {
        await pool.end();
    });

    it('chaque vue lue par le front a les colonnes et les types du contrat', async () => {
        const expected: ViewColumns = contract;
        const actual = await withFreshViews(pool, VIEW_REGISTRY, client => readViewColumns(client, Object.keys(expected)));

        // En cas d'échec : coordonner le changement avec le front, puis mettre à
        // jour front-views.contract.json (voir aggregat/repo.md > "Contrat avec le front").
        expect(contractViolations(expected, actual)).toEqual([]);
    }, 120_000);
});
