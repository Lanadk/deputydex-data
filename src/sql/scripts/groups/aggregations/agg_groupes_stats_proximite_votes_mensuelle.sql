-- OK VALIDE (2026-12-08, fixtures proximite.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_proximite_votes_mensuelle
-- ============================================================
-- Proximité de vote entre groupes parlementaires, par mois
--
-- Même définition que agg_groupes_stats_proximite_votes_legislature
-- (position recalculée depuis les décomptes, égalités et groupes sans
-- vote exprimé exclus, scrutins SPO / SPS seulement, aucun seuil de
-- votants), découpée par mois du scrutin. La somme des mois redonne la
-- ligne de la législature.
--
-- Colonnes : celles de la vue législature, plus
--   - mois                         : premier jour du mois du scrutin
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_proximite_votes_mensuelle AS
WITH decomptes AS (
    SELECT
        sga.scrutin_uid,
        sga.groupe_id,
        sga.groupe_legislature AS legislature,
        date_trunc('month', s.date_scrutin)::date AS mois,
        COALESCE(sga.pour, 0)        AS pour,
        COALESCE(sga.contre, 0)      AS contre,
        COALESCE(sga.abstentions, 0) AS abstentions
    FROM scrutins_groupes_agregats sga
             INNER JOIN scrutins s
                        ON s.uid = sga.scrutin_uid
    WHERE s.type_scrutin_code IN ('SPO', 'SPS')
      AND s.date_scrutin IS NOT NULL
),
     positions_politiques AS (
         SELECT
             d.scrutin_uid,
             d.groupe_id,
             d.legislature,
             d.mois,
             CASE
                 WHEN d.pour > d.contre AND d.pour > d.abstentions THEN 'pour'
                 WHEN d.contre > d.pour AND d.contre > d.abstentions THEN 'contre'
                 WHEN d.abstentions > d.pour AND d.abstentions > d.contre THEN 'abstention'
             END AS position_majoritaire
         FROM decomptes d
     ),
     paires_groupes AS (
         SELECT
             a.legislature,
             a.mois,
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
     ),
     proximite_base AS (
         SELECT
             pg.legislature,
             pg.mois,
             pg.groupe_a_id,
             pg.groupe_b_id,
             COUNT(*) AS nb_scrutins_communs,
             COUNT(*) FILTER (
                 WHERE pg.position_a = pg.position_b
                 ) AS nb_scrutins_alignes
         FROM paires_groupes pg
         GROUP BY
             pg.legislature,
             pg.mois,
             pg.groupe_a_id,
             pg.groupe_b_id
     )
SELECT
    pb.legislature,
    pb.mois,
    pb.groupe_a_id,
    rga.code AS groupe_a_code,
    rga.libelle AS groupe_a_libelle,
    pb.groupe_b_id,
    rgb.code AS groupe_b_code,
    rgb.libelle AS groupe_b_libelle,
    pb.nb_scrutins_communs,
    pb.nb_scrutins_alignes,
    ROUND(
            pb.nb_scrutins_alignes::numeric
                / NULLIF(pb.nb_scrutins_communs, 0),
            4
    ) AS taux_proximite
FROM proximite_base pb
         LEFT JOIN ref_groupes rga
                   ON rga.groupe_id = pb.groupe_a_id
                       AND rga.groupe_legislature = pb.legislature
         LEFT JOIN ref_groupes rgb
                   ON rgb.groupe_id = pb.groupe_b_id
                       AND rgb.groupe_legislature = pb.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_proximite_votes_mensuelle_uq ON agg_groupes_stats_proximite_votes_mensuelle (legislature, mois, groupe_a_id, groupe_b_id);
