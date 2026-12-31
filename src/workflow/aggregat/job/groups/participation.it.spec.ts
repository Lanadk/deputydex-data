import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// Participation des groupes : agg_groupes_stats_participation_legislature (ratio
// pondéré), _mensuelle (moyenne des taux individuels) et la moyenne de l'Assemblée.
// Mêmes règles que agg_deputes_stats_votes. Législature fictive 94, en 2001.
const LEG = 94;
const GA = 'PO_IT_GP_A';
const GB = 'PO_IT_GP_B';
const D1 = 'PA_IT_GP_1';
const D2 = 'PA_IT_GP_2';
const D3 = 'PA_IT_GP_3';
const VUES = [
    'agg_groupes_stats_participation_legislature',
    'agg_groupes_stats_participation_mensuelle',
    'agg_assemblee_stats_participation_legislature',
];

describe('participation des groupes (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-gp-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS ${[...VUES].reverse().join(', ')} CASCADE`);
        await pool.query(`DELETE FROM votes_deputes WHERE scrutin_uid LIKE 'VT_IT_GP%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_GP%'`);
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid IN ($1, $2, $3)`, [D1, D2, D3]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2)`, [GA, GB]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2)`, [GA, GB]);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2, $3)`, [D1, D2, D3]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_GP%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2, $3)`, [D1, D2, D3]);
    }

    const mandat = (uid: string, acteur: string, type: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $5, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_GP_AN', $7, $3)`,
            [uid, acteur, LEG, type, debut, fin, h(uid)]);

    const membre = (acteur: string, groupe: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, legislature_snapshot, row_hash)
             VALUES ($1, $2, $3, $4, $5, $3, $6)`,
            [acteur, groupe, LEG, debut, fin, h(`${acteur}-${groupe}`)]);

    const scrutin = (uid: string, date: string, type: string | null = null) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

    // groupe : groupe sous lequel l'AN a publié le vote (pas forcément celui du jour).
    const vote = (scrutinUid: string, acteur: string, groupe: string, position: string, cause?: string) =>
        pool.query(
            `INSERT INTO votes_deputes (scrutin_uid, depute_id, groupe_id, groupe_legislature, position, cause_position, row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $4)`,
            [scrutinUid, acteur, groupe, LEG, position, cause ?? null, h(`${scrutinUid}-${acteur}`)]);

    beforeAll(async () => {
        pool = createTestPool();
        await nettoyer();

        for (const [g, code] of [[GA, 'GA'], [GB, 'GB']]) {
            await pool.query(`INSERT INTO groupes_parlementaires (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [g, h(g), LEG]);
            await pool.query(`INSERT INTO ref_groupes (groupe_id, groupe_legislature, code, libelle) VALUES ($1, $2, $3, $3)`, [g, LEG, code]);
        }
        for (const d of [D1, D2, D3]) {
            await pool.query(`INSERT INTO acteurs (uid, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(d), LEG]);
            await pool.query(`INSERT INTO deputes (id, row_hash, legislature_snapshot) VALUES ($1, $2, $3)`, [d, h(`d-${d}`), LEG]);
            await mandat(`PM_IT_GP_${d}`, d, 'ASSEMBLEE', '2001-01-01', '2001-02-28');
        }
        // D1 dans A ; D2 passe de A à B le 12 (les deux appartenances couvrent ce jour :
        // seule la plus récente compte) ; D3 dans B, ministre du 18 au 22 janvier.
        await membre(D1, GA, '2001-01-01', null);
        await membre(D2, GA, '2001-01-01', '2001-01-12');
        await membre(D2, GB, '2001-01-12', null);
        await membre(D3, GB, '2001-01-01', null);
        await mandat('PM_IT_GP_D3_GOUV', D3, 'GOUVERNEMENT', '2001-01-18', '2001-01-22');

        await scrutin('VT_IT_GP_1', '2001-01-05');
        await scrutin('VT_IT_GP_2', '2001-01-12');
        await scrutin('VT_IT_GP_3', '2001-01-20');
        await scrutin('VT_IT_GP_4', '2001-02-05');
        await scrutin('VT_IT_GP_MOC', '2001-01-25', 'MOC');

        // D1 : préside la séance au 1 (statutaire), pour au 2, absent au 3, pour au 4, vote la censure.
        await vote('VT_IT_GP_1', D1, GA, 'non_votant', 'PSE');
        await vote('VT_IT_GP_2', D1, GA, 'pour');
        await vote('VT_IT_GP_4', D1, GA, 'pour');
        await vote('VT_IT_GP_MOC', D1, GA, 'pour');
        // D2 : pour au 1 (A) ; pour au 2, publié sous son ancien groupe A mais compté pour B ;
        // contre au 3 ; absent au 4.
        await vote('VT_IT_GP_1', D2, GA, 'pour');
        await vote('VT_IT_GP_2', D2, GA, 'pour');
        await vote('VT_IT_GP_3', D2, GB, 'contre');
        // D3 : absent aux 1 et 2, ministre au 3 (pas attendu), pour au 4.
        await vote('VT_IT_GP_4', D3, GB, 'pour');

        for (const vue of VUES) await runSqlFile(pool, path.join(aggregationScriptsDir('groups'), `${vue}.sql`));
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    it('législature : ratio pondéré ; censure, statutaire et ministre hors dénominateur ; groupe du jour', async () => {
        const rows = (await pool.query(
            `SELECT code, nb_deputes_concernes::int, nb_scrutins_eligibles_total::int, nb_scrutins_participes_total::int,
                    taux_participation_legislature::float
             FROM agg_groupes_stats_participation_legislature WHERE legislature = $1 ORDER BY code`, [LEG])).rows;
        expect(rows).toEqual([
            // A : D1 éligible aux 2, 3, 4 (2 votes) ; D2 au 1 (1 vote) → 3 / 4.
            { code: 'GA', nb_deputes_concernes: 2, nb_scrutins_eligibles_total: 4, nb_scrutins_participes_total: 3, taux_participation_legislature: 75 },
            // B : D2 aux 2, 3, 4 (2 votes, dont celui publié sous A) ; D3 aux 1, 2, 4 (1 vote) → 3 / 6.
            { code: 'GB', nb_deputes_concernes: 2, nb_scrutins_eligibles_total: 6, nb_scrutins_participes_total: 3, taux_participation_legislature: 50 },
        ]);
    });

    it('mensuelle : moyenne des taux individuels du mois', async () => {
        const rows = (await pool.query(
            `SELECT code, to_char(mois, 'YYYY-MM') AS mois, nb_deputes_concernes::int, nb_scrutins_mois::int,
                    taux_participation_moyen_deputes::float
             FROM agg_groupes_stats_participation_mensuelle WHERE legislature = $1 ORDER BY code, mois`, [LEG])).rows;
        expect(rows).toEqual([
            // A, janvier : D1 1/2 (2 et 3), D2 1/1 (1) → 75 ; février : D1 1/1.
            { code: 'GA', mois: '2001-01', nb_deputes_concernes: 2, nb_scrutins_mois: 3, taux_participation_moyen_deputes: 75 },
            { code: 'GA', mois: '2001-02', nb_deputes_concernes: 1, nb_scrutins_mois: 1, taux_participation_moyen_deputes: 100 },
            // B, janvier : D2 2/2 (2 et 3), D3 0/2 (1 et 2) → 50 ; février : D2 0/1, D3 1/1 → 50.
            { code: 'GB', mois: '2001-01', nb_deputes_concernes: 2, nb_scrutins_mois: 3, taux_participation_moyen_deputes: 50 },
            { code: 'GB', mois: '2001-02', nb_deputes_concernes: 2, nb_scrutins_mois: 1, taux_participation_moyen_deputes: 50 },
        ]);
    });

    it('Assemblée : moyenne simple des taux des groupes', async () => {
        const { rows } = await pool.query(
            `SELECT taux_participation_moyen_assemblee::float FROM agg_assemblee_stats_participation_legislature WHERE legislature = $1`, [LEG]);
        expect(rows).toEqual([{ taux_participation_moyen_assemblee: 62.5 }]);
    });
});
