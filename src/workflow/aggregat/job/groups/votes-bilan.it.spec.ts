import { Pool } from 'pg';
import * as path from 'path';
import { runSqlFile } from '../../../_common/infrastructure/db/sqlRunner';
import { createTestPool } from '../../../_common/infrastructure/db/test-helpers/testDbPool';
import { aggregationScriptsDir } from '../domainAggregation';

// agg_groupes_stats_votes_bilan : positions publiées (groupe du vote) + absents
// reconstitués (membres du groupe à la date du scrutin sans ligne de vote).
// Législature fictive 96, en janvier 2001.
const LEG = 96;
const GA = 'PO_IT_VB_A';
const GB = 'PO_IT_VB_B';
const D1 = 'PA_IT_VB_1';
const D2 = 'PA_IT_VB_2';
const D3 = 'PA_IT_VB_3';
const VUE = path.join(aggregationScriptsDir('groups'), 'agg_groupes_stats_votes_bilan.sql');

describe('agg_groupes_stats_votes_bilan (integration)', () => {
    let pool: Pool;
    const h = (s: string) => `it-vb-${s}`;

    async function nettoyer() {
        await pool.query(`DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_votes_bilan CASCADE`);
        await pool.query(`DELETE FROM votes_deputes WHERE scrutin_uid LIKE 'VT_IT_VB%'`);
        await pool.query(`DELETE FROM scrutins WHERE uid LIKE 'VT_IT_VB%'`);
        await pool.query(`DELETE FROM acteurs_groupes WHERE acteur_uid IN ($1, $2, $3)`, [D1, D2, D3]);
        await pool.query(`DELETE FROM ref_groupes WHERE groupe_id IN ($1, $2)`, [GA, GB]);
        await pool.query(`DELETE FROM groupes_parlementaires WHERE id IN ($1, $2)`, [GA, GB]);
        await pool.query(`DELETE FROM deputes WHERE id IN ($1, $2, $3)`, [D1, D2, D3]);
        await pool.query(`DELETE FROM mandats WHERE uid LIKE 'PM_IT_VB%'`);
        await pool.query(`DELETE FROM acteurs WHERE uid IN ($1, $2, $3)`, [D1, D2, D3]);
    }

    const membre = (acteur: string, groupe: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO acteurs_groupes (acteur_uid, groupe_id, groupe_legislature, date_debut, date_fin, legislature_snapshot, row_hash)
             VALUES ($1, $2, $3, $4, $5, $3, $6)`,
            [acteur, groupe, LEG, debut, fin, h(`${acteur}-${groupe}`)]);

    const mandat = (uid: string, acteur: string, type: string, debut: string, fin: string | null) =>
        pool.query(
            `INSERT INTO mandats (uid, acteur_uid, legislature, type_organe, date_debut, date_fin, mandature_date_prise_fonction,
                                  preseance, nomin_principale, code_qualite, lib_qualite, lib_qualite_sex, organe_uid,
                                  row_hash, legislature_snapshot)
             VALUES ($1, $2, $3, $4, $5, $6, $5, 0, 0, 'Membre', 'Membre', 'Membre', 'PO_IT_VB_AN', $7, $3)`,
            [uid, acteur, LEG, type, debut, fin, h(uid)]);

    const scrutin = (uid: string, date: string, type: string | null = null) =>
        pool.query(`INSERT INTO scrutins (uid, date_scrutin, type_scrutin_code, row_hash, legislature_snapshot, legislature) VALUES ($1, $2, $3, $4, $5, $5::int)`,
            [uid, date, type, h(uid), LEG]);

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
        }
        // D1 dans A tout le mois ; D2 passe de A à B le 12 (les deux appartenances
        // couvrent ce jour-là : seule la plus récente compte) ; D3 dans B.
        await membre(D1, GA, '2001-01-01', null);
        await membre(D2, GA, '2001-01-01', '2001-01-12');
        await membre(D2, GB, '2001-01-12', null);
        await membre(D3, GB, '2001-01-01', null);
        // Tous trois députés tout le mois ; D3 ministre du 18 au 22 (pas attendu au 3e
        // scrutin, même s'il reste inscrit dans son groupe), puis de retour.
        for (const d of [D1, D2, D3]) await mandat(`PM_IT_VB_${d}`, d, 'ASSEMBLEE', '2001-01-01', '2001-01-31');
        await mandat('PM_IT_VB_D3_GOUV', D3, 'GOUVERNEMENT', '2001-01-18', '2001-01-22');

        await scrutin('VT_IT_VB_1', '2001-01-05');
        await scrutin('VT_IT_VB_2', '2001-01-12');
        await scrutin('VT_IT_VB_3', '2001-01-20');
        await scrutin('VT_IT_VB_4', '2001-01-25');
        // Motion de censure : seuls les « pour » sont publiés — hors bilan.
        await scrutin('VT_IT_VB_MOC', '2001-01-26', 'MOC');

        // Scrutin 1 : D1 pour, D2 contre (A) ; D3 absent (aucune ligne).
        await vote('VT_IT_VB_1', D1, GA, 'pour');
        await vote('VT_IT_VB_1', D2, GA, 'contre');
        // Scrutin 2 : D1 abstention ; D2 pour, déjà sous B ; D3 préside la séance.
        await vote('VT_IT_VB_2', D1, GA, 'abstention');
        await vote('VT_IT_VB_2', D2, GB, 'pour');
        await vote('VT_IT_VB_2', D3, GB, 'non_votant', 'PSE');
        // Scrutin 3 : D1 et D2 absents ; D3 ministre (pas attendu).
        // Scrutin 4 : D3 contre ; D1 et D2 absents.
        await vote('VT_IT_VB_4', D3, GB, 'contre');
        // Censure : D1 la vote.
        await vote('VT_IT_VB_MOC', D1, GA, 'pour');

        await runSqlFile(pool, VUE);
    });

    afterAll(async () => {
        await nettoyer();
        await pool.end();
    });

    const ligne = async (groupe: string) =>
        (await pool.query(
            `SELECT code, nb_scrutins, nb_scrutins_participes, nb_pour, nb_contre, nb_abstentions,
                    nb_non_votants, nb_absents, nb_positions
             FROM agg_groupes_stats_votes_bilan WHERE groupe_id = $1 AND legislature = $2`, [groupe, LEG])).rows[0];

    it('compte les positions publiées et les absents reconstitués ; la censure est hors bilan', async () => {
        // A : membres aux 4 scrutins ; votes aux 1 et 2 ; D1 absent aux 3 et 4.
        // Le « pour » de D1 à la censure n'est pas compté, la censure n'est pas un scrutin du bilan.
        expect(await ligne(GA)).toEqual({
            code: 'GA',
            nb_scrutins: 4,
            nb_scrutins_participes: 2,
            nb_pour: 1,
            nb_contre: 1,
            nb_abstentions: 1,
            nb_non_votants: 0,
            nb_absents: 2,
            nb_positions: 5,
        });
    });

    it("changement de groupe le jour d'un scrutin : nouveau groupe ; non-votant et ministre ne sont pas absents", async () => {
        // B : D3 absent au 1, D2 absent aux 3 et 4 ; présidence de séance de D3 = non-votant ;
        // D3 ministre au 3 : ni absent ni attendu.
        expect(await ligne(GB)).toEqual({
            code: 'GB',
            nb_scrutins: 4,
            nb_scrutins_participes: 2,
            nb_pour: 1,
            nb_contre: 1,
            nb_abstentions: 0,
            nb_non_votants: 1,
            nb_absents: 3,
            nb_positions: 6,
        });
    });
});
