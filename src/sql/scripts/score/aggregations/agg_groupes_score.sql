-- ============================================================
-- VIEW : agg_groupes_score
-- ============================================================
-- Score d'activité global d'un groupe politique, par législature
-- (carte de score de la fiche groupe), à partir des scores globaux de
-- ses députés (agg_deputes_score).
--
-- Logique :
--   - membres : députés dont c'est le groupe principal
--   - score : médiane des scores globaux de ses membres classés,
--     arrondie à l'entier inférieur
--   - rang : rang de cette médiane parmi les groupes de la législature
--     (1 = la plus haute, ex æquo au même rang)
--   - groupes : hors non-inscrits et groupes non référencés
--     (ref_groupes code NI… ou TBD)
--   - classement : groupes d'au moins 15 membres (seuil de constitution
--     d'un groupe à l'Assemblée) ; en dessous, reste d'un groupe renommé
--     en cours de législature, avec score mais sans rang
--
-- Colonnes :
--   - legislature, groupe_uid
--   - score, rang, effectif (nombre de groupes classés)
--   - nb_deputes : membres classés
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_score AS
WITH groupes AS (
    SELECT d.legislature,
           d.groupe_uid,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY d.score) FILTER (WHERE d.score IS NOT NULL) AS score,
           COUNT(*) FILTER (WHERE d.score IS NOT NULL)                                          AS nb_deputes,
           COUNT(*)                                                                             AS nb_membres
    FROM agg_deputes_score d
             JOIN ref_groupes rg
                  ON rg.groupe_id = d.groupe_uid
                      AND rg.groupe_legislature = d.legislature
    WHERE rg.code <> 'TBD'
      AND rg.code NOT LIKE 'NI%'
    GROUP BY d.legislature, d.groupe_uid
),
     classes AS (
         SELECT legislature,
                groupe_uid,
                RANK() OVER (PARTITION BY legislature ORDER BY score DESC) AS rang,
                COUNT(*) OVER (PARTITION BY legislature)                 AS effectif
         FROM groupes
         WHERE score IS NOT NULL
           AND nb_membres >= 15
     )
SELECT g.legislature,
       g.groupe_uid,
       FLOOR(g.score)::int AS score,
       c.rang::int         AS rang,
       c.effectif::int     AS effectif,
       g.nb_deputes::int   AS nb_deputes
FROM groupes g
         LEFT JOIN classes c
                   ON c.legislature = g.legislature
                       AND c.groupe_uid = g.groupe_uid;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_score_uq ON agg_groupes_score (legislature, groupe_uid);
