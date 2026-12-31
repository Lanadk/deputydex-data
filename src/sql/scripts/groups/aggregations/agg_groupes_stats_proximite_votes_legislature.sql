-- OK VALIDE (2026-12-08, fixtures proximite.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_proximite_votes_legislature
-- ============================================================
-- Proximité de vote entre groupes parlementaires, par législature
--
-- Logique :
--   - Position d'un groupe sur un scrutin = la position la plus
--     fréquente parmi ses votes exprimés (pour, contre, abstention),
--     RECALCULÉE depuis les décomptes (scrutins_groupes_agregats,
--     délégations comprises). Le champ publié
--     scrutins_groupes.position_majoritaire n'est PAS lu : il vaut
--     « pour » quand aucun membre n'a voté, et contredit le décompte sur
--     environ 3 % des lignes en L17 (ex. scrutin 10307 : « pour » avec
--     2 pour et 13 contre). Même calcul que la cohésion.
--   - Pas de position (le groupe sort de la comparaison sur ce scrutin) :
--       * aucun vote exprimé ;
--       * égalité entre les deux positions les plus fréquentes.
--   - Scrutins publics de l'Assemblée seulement (SPO, SPS), comme la
--     rémunération. Exclus :
--       * motions de censure (MOC) : seuls les « pour » y sont recensés
--         (art. 49, al. 2 de la Constitution), les groupes y
--         paraîtraient tous d'accord ;
--       * Congrès (SSG) : les groupes du Sénat y votent aussi.
--   - Aucun seuil de votants : un seul vote exprimé suffit à donner une
--     position (décision du 2026-12-08).
--   - Proximité d'une paire = part des scrutins où les deux groupes ont
--     une position et où elle est la même.
--
-- Colonnes :
--   - legislature                  : législature
--   - groupe_a_id                  : identifiant technique du groupe A
--   - groupe_a_code                : code court du groupe A
--   - groupe_a_libelle             : nom du groupe A
--   - groupe_b_id                  : identifiant technique du groupe B
--   - groupe_b_code                : code court du groupe B
--   - groupe_b_libelle             : nom du groupe B
--   - nb_scrutins_communs          : scrutins où les deux groupes ont une position
--   - nb_scrutins_alignes          : scrutins où ces positions sont identiques
--   - taux_proximite               : score de proximité entre 0 et 1
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_proximite_votes_legislature AS
WITH decomptes AS (
    SELECT
        sga.scrutin_uid,
        sga.groupe_id,
        sga.groupe_legislature AS legislature,
        COALESCE(sga.pour, 0)        AS pour,
        COALESCE(sga.contre, 0)      AS contre,
        COALESCE(sga.abstentions, 0) AS abstentions
    FROM scrutins_groupes_agregats sga
             INNER JOIN scrutins s
                        ON s.uid = sga.scrutin_uid
    WHERE s.type_scrutin_code IN ('SPO', 'SPS')
),
     -- [etape:positions-des-groupes]
     positions_politiques AS (
         SELECT
             d.scrutin_uid,
             d.groupe_id,
             d.legislature,
             CASE
                 WHEN d.pour > d.contre AND d.pour > d.abstentions THEN 'pour'
                 WHEN d.contre > d.pour AND d.contre > d.abstentions THEN 'contre'
                 WHEN d.abstentions > d.pour AND d.abstentions > d.contre THEN 'abstention'
             END AS position_majoritaire
         FROM decomptes d
     -- [/etape:positions-des-groupes]
     ),
     -- [etape:paires]
     paires_groupes AS (
         SELECT
             a.legislature,
             a.scrutin_uid,
             a.groupe_id AS groupe_a_id,
             b.groupe_id AS groupe_b_id,
             a.position_majoritaire AS position_a,
             b.position_majoritaire AS position_b
         FROM positions_politiques a
                  INNER JOIN positions_politiques b
                             ON b.scrutin_uid = a.scrutin_uid
                                 AND b.legislature = a.legislature
                                 AND a.groupe_id < b.groupe_id
         WHERE a.position_majoritaire IS NOT NULL
           AND b.position_majoritaire IS NOT NULL
     -- [/etape:paires]
     ),
     proximite_base AS (
         SELECT
             pg.legislature,
             pg.groupe_a_id,
             pg.groupe_b_id,
             COUNT(*) AS nb_scrutins_communs,
             COUNT(*) FILTER (
                 WHERE pg.position_a = pg.position_b
                 ) AS nb_scrutins_alignes
         FROM paires_groupes pg
         GROUP BY
             pg.legislature,
             pg.groupe_a_id,
             pg.groupe_b_id
     )
SELECT
    pb.legislature,
    pb.groupe_a_id,
    rga.code AS groupe_a_code,
    rga.libelle AS groupe_a_libelle,
    pb.groupe_b_id,
    rgb.code AS groupe_b_code,
    rgb.libelle AS groupe_b_libelle,
    pb.nb_scrutins_communs,
    pb.nb_scrutins_alignes,
    -- [etape:taux-de-proximite]
    ROUND(
            pb.nb_scrutins_alignes::numeric
                / NULLIF(pb.nb_scrutins_communs, 0),
            4
    ) AS taux_proximite
    -- [/etape:taux-de-proximite]
FROM proximite_base pb
         LEFT JOIN ref_groupes rga
                   ON rga.groupe_id = pb.groupe_a_id
                       AND rga.groupe_legislature = pb.legislature
         LEFT JOIN ref_groupes rgb
                   ON rgb.groupe_id = pb.groupe_b_id
                       AND rgb.groupe_legislature = pb.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_proximite_votes_legislature_uq ON agg_groupes_stats_proximite_votes_legislature (legislature, groupe_a_id, groupe_b_id);
