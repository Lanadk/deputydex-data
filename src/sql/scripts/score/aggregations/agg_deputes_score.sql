-- ============================================================
-- VIEW : agg_deputes_score
-- ============================================================
-- Score d'activité global d'un député, par législature (carte de
-- score de la fiche député), à partir de agg_deputes_score_themes.
--
-- Logique :
--   - moyenne pondérée : Σ poids × percentile ÷ Σ poids, sur les thèmes
--     où il est classé (le poids d'un thème non compté est redistribué)
--   - classé : ses thèmes classés pèsent au moins la moitié du poids
--     total ; sinon score, rang et effectif NULL
--   - score : part des députés classés de la législature dont la
--     moyenne est STRICTEMENT inférieure à la sienne, sur 100, arrondie
--     à l'entier inférieur (même règle que les thèmes)
--   - rang : 1 = meilleure moyenne, ex æquo au même rang
--   - ex æquo : moyennes égales à 12 décimales. Les percentiles sont des
--     divisions en numeric arrondies vers la 20e décimale : deux moyennes
--     égales en valeur exacte peuvent différer de ~1e-21 et, sans
--     arrondi, ne seraient pas ex æquo
--
-- Colonnes :
--   - legislature, acteur_uid, groupe_uid (groupe principal)
--   - poids_classes : part du poids total couverte par ses thèmes classés (%)
--   - moyenne       : moyenne pondérée de ses percentiles de thème (0 à 1)
--   - score, rang, effectif : comme dans agg_deputes_score_themes
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_score AS
-- [etape:moyenne-ponderee]
WITH deputes AS (
    SELECT legislature,
           acteur_uid,
           groupe_uid,
           SUM(poids) FILTER (WHERE percentile IS NOT NULL)                AS poids_classes,
           SUM(poids * percentile) / NULLIF(SUM(poids) FILTER (WHERE percentile IS NOT NULL), 0) AS moyenne
    FROM agg_deputes_score_themes
    GROUP BY legislature, acteur_uid, groupe_uid
),
-- [/etape:moyenne-ponderee]
-- [etape:rang-sur-cent]
     classes AS (
         SELECT legislature,
                acteur_uid,
                RANK() OVER (PARTITION BY legislature ORDER BY ROUND(moyenne, 12)) - 1    AS moins_bons,
                RANK() OVER (PARTITION BY legislature ORDER BY ROUND(moyenne, 12) DESC)   AS rang,
                COUNT(*) OVER (PARTITION BY legislature)                       AS effectif
         FROM deputes
         WHERE poids_classes >= 50
     )
-- [/etape:rang-sur-cent]
SELECT d.legislature,
       d.acteur_uid,
       d.groupe_uid,
       ROUND(COALESCE(d.poids_classes, 0), 1)                     AS poids_classes,
       d.moyenne,
       (c.moins_bons * 100 / GREATEST(c.effectif - 1, 1))::int    AS score,
       c.rang::int                                                AS rang,
       c.effectif::int                                            AS effectif
FROM deputes d
         LEFT JOIN classes c
                   ON c.legislature = d.legislature
                       AND c.acteur_uid = d.acteur_uid;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_score_uq ON agg_deputes_score (legislature, acteur_uid);
