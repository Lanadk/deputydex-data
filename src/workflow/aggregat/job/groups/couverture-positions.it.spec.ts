import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_groupes_stats_couverture_scrutins : scrutins SPO/SPS tenus pendant la vie
// du groupe (dates de l'organe), qu'il ait voté ou non.
// agg_groupes_stats_votes_positions_politiques : répartition pour / contre /
// abstention des votes individuels, non-votants, censures et Congrès exclus.
// Législature fictive 91, en mars 2001.
const LEG = 91;
const GA = 'PO_IT_CP_A';   // toute la législature
const GB = 'PO_IT_CP_B';   // dissous le 15
const GC = 'PO_IT_CP_C';   // créé le 16, successeur de B
const GN = 'PO_IT_CP_N';   // sans dates d'organe (comme PO0)
const GS = 'PO_IT_CP_S';   // groupe du Sénat (Congrès)
const GROUPES = [GA, GB, GC, GN, GS];
const D1 = 'PA_IT_CP_1';
const D2 = 'PA_IT_CP_2';
const D3 = 'PA_IT_CP_3';
const DEPUTES = [D1, D2, D3];
const VUE_COUVERTURE = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_couverture_scrutins.sql');
const VUE_POSITIONS = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_votes_positions_politiques.sql');

describe('agg_groupes_stats_couverture_scrutins et _votes_positions_politiques (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-cp-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_couverture_scrutins CASCADE`);
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_votes_positions_politiques CASCADE`);
        await pool.query(`DELETE FROM votes_deputes WHERE scrutin_uid LIKE 'VT_IT_CP%'`);
        await pool.query(`DELETE FROM scrutins_groupes WHERE scrutin_uid LIKE 'VT_IT_CP%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_CP%'`);
        await pool.query(`DELETE FROM deputes WHERE id = ANY($1)`, [DEPUTES]);
        await pool.query(`DELETE FROM acteurs WHERE uid = ANY($1)`, [DEPUTES]);
        await pool.query(`DELETE FROM organes WHERE uid = ANY($1)`, [GROUPES]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id = ANY($1)`, [GROUPES]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id = ANY($1)`, [GROUPES]);
    }

    const groupe = async (id: string, code: string, debut: string | null, fin: string | null, codeType = 'GP') => {
        await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [id, h(id), LEG]);
        await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [id, LEG, code]);
        if (debut) {
            await pool.query(
                `INSERT INTO organes (uid, code_type, date_debut, date_fin, legislature, row_hash, legislature_snapshot)
                 VALUES ($1, $2, $3, $4, $5, $6, $5)`,
                [id, codeType, debut, fin, LEG, h(`o-${id}`)]);
        }
    };

    const scrutin = (uid: string, date: string, type: string) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

    // Groupe listé dans le décompte du scrutin (sans incidence sur la couverture).
    const liste = (scrutinUid: string, groupeId: string) =>
        pool.query(
            `INSERT INTO scrutins_groupes (scrutin_uid, groupe_id, groupe_legislature, row_hash, legislature_snapshot) VALUES ($1, $2, $3, $4, $3)`,
            [scrutinUid, groupeId, LEG, h(`sg-${scrutinUid}-${groupeId}`)]);

    const vote = (scrutinUid: string, acteur: string, groupeId: string, position: string, delegation = false, cause?: string) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, groupe_id, groupe_legislature, position, cause_position, par_delegation, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $4)`,
            [scrutinUid, acteur, groupeId, LEG, position, cause ?? null, delegation, h(`${scrutinUid}-${acteur}`)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        await groupe(GA, 'GA', '2001-03-01', null);
        await groupe(GB, 'GB', '2001-03-01', '2001-03-15');
        await groupe(GC, 'GC', '2001-03-16', null);
        await groupe(GN, 'GN', null, null);
        await groupe(GS, 'GS', '1990-01-01', null, 'GROUPESENAT');
        for (const d of DEPUTES) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(`d-${d}`), LEG]);
        }

        // 4 scrutins retenus (1, 2, 3, 6) ; censure et Congrès exclus.
        await scrutin('VT_IT_CP_1', '2001-03-05', 'SPO');
        await scrutin('VT_IT_CP_2', '2001-03-15', 'SPS');   // dernier jour de B : compté pour B
        await scrutin('VT_IT_CP_3', '2001-03-20', 'SPO');
        await scrutin('VT_IT_CP_4', '2001-03-21', 'MOC');
        await scrutin('VT_IT_CP_5', '2001-03-22', 'SSG');
        await scrutin('VT_IT_CP_6', '2001-03-25', 'SPO');

        // N listé dans deux scrutins sans avoir de dates : 0 scrutin couvert.
        await liste('VT_IT_CP_1', GN);
        await liste('VT_IT_CP_3', GN);

        // A : D1 et D2 (délégation au 1er scrutin) ; D1 préside la séance au 3e.
        await vote('VT_IT_CP_1', D1, GA, 'pour');
        await vote('VT_IT_CP_1', D2, GA, 'contre', true);
        await vote('VT_IT_CP_2', D1, GA, 'pour');
        await vote('VT_IT_CP_2', D2, GA, 'abstention');
        await vote('VT_IT_CP_3', D1, GA, 'non_votant', false, 'PSE');
        await vote('VT_IT_CP_4', D1, GA, 'pour');
        await vote('VT_IT_CP_4', D2, GA, 'pour');
        await vote('VT_IT_CP_6', D1, GA, 'contre');
        await vote('VT_IT_CP_6', D2, GA, 'pour');
        // C : D3.
        await vote('VT_IT_CP_3', D3, GC, 'pour');
        await vote('VT_IT_CP_5', D3, GC, 'abstention');
        await vote('VT_IT_CP_6', D3, GC, 'abstention');

        await runSqlFile(pool, VUE_COUVERTURE);
        await runSqlFile(pool, VUE_POSITIONS);
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it("couverture : scrutins SPO/SPS pendant la vie du groupe de l'Assemblée, bornes incluses", async () => {
        const rows = (await pool.query(
            `SELECT code, nb_scrutins_couverts::int couverts, nb_scrutins_legislature::int total, taux_couverture_scrutins::float taux
             FROM agg_groupes_stats_couverture_scrutins WHERE legislature = $1 ORDER BY code`, [LEG])).rows;
        expect(rows).toEqual([
            // A : 1, 2, 3 et 6.
            { code: 'GA', couverts: 4, total: 4, taux: 100 },
            // B : 1 et 2 (dissous le 15, jour du 2e scrutin).
            { code: 'GB', couverts: 2, total: 4, taux: 50 },
            // C : 3 et 6 (créé le 16).
            { code: 'GC', couverts: 2, total: 4, taux: 50 },
            // N : listé aux scrutins 1 et 3, mais sans dates d'organe.
            { code: 'GN', couverts: 0, total: 4, taux: 0 },
            // S : groupe du Sénat, en place tout le mois mais hors Assemblée.
            { code: 'GS', couverts: 0, total: 4, taux: 0 },
        ]);
    });

    it('positions : pour / contre / abstention, délégations comprises, sans non-votants, censures ni Congrès', async () => {
        const rows = (await pool.query(
            `SELECT code, position, nb_votes::int votes, total_votes::int total, pourcentage::float pct
             FROM agg_groupes_stats_votes_positions_politiques WHERE legislature = $1 ORDER BY code, position`, [LEG])).rows;
        expect(rows).toEqual([
            // A : pour aux 1 (D1), 2 (D1), 6 (D2) ; contre aux 1 (D2, délégation), 6 (D1) ;
            // abstention au 2 (D2) ; non-votant au 3 et censure (2 pour) ignorés.
            { code: 'GA', position: 'abstention', votes: 1, total: 6, pct: 16.67 },
            { code: 'GA', position: 'contre', votes: 2, total: 6, pct: 33.33 },
            { code: 'GA', position: 'pour', votes: 3, total: 6, pct: 50 },
            // C : pour au 3, abstention au 6 ; l'abstention au Congrès est ignorée.
            { code: 'GC', position: 'abstention', votes: 1, total: 2, pct: 50 },
            { code: 'GC', position: 'pour', votes: 1, total: 2, pct: 50 },
        ]);
    });
});
