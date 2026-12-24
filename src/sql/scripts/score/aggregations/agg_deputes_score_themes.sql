-- ============================================================
-- VIEW : agg_deputes_score_themes
-- ============================================================
-- Score d'un député sur chaque thème du score d'activité, par
-- législature (détail du score de la fiche député). Valeurs brutes :
-- mv_deputes_score_valeurs ; thèmes, poids et seuils : ref_score_themes.
--
-- Logique :
--   - classé sur un thème : base >= seuil du thème ; sinon score, rang
--     et effectif NULL (le thème n'est pas compté, son poids est
--     redistribué dans agg_deputes_score)
--   - score : part des députés classés de la législature qu'il fait
--     STRICTEMENT mieux que sur le thème, sur 100, arrondie à l'entier
--     inférieur : (rang croissant − 1) × 100 ÷ (classés − 1), en entiers
--     Les ex æquo ont le même score : tous les députés sans rapport ont 0
--   - rang : 1 = valeur la plus haute, ex æquo au même rang
--   - thèmes de poids 0 : absents de la vue
--
-- Colonnes :
--   - legislature, acteur_uid, groupe_uid (groupe principal), theme
--   - libelle, description, unite : du référentiel
--   - poids       : poids du thème en % du total des thèmes actifs
--   - valeur      : valeur brute arrondie à 2 décimales (NULL si base nulle)
--   - base        : base du thème (scrutins attendus, convocations, mois)
--   - percentile  : part exacte des classés qu'il fait mieux que (0 à 1),
--                   pour la moyenne pondérée de agg_deputes_score
--   - score       : percentile × 100, arrondi à l'entier inférieur
--   - rang        : rang parmi les classés
--   - effectif    : nombre de députés classés sur le thème
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_score_themes AS
WITH themes AS (
    SELECT theme, libelle, description, unite, seuil,
           poids * 100.0 / SUM(poids) OVER () AS poids
    FROM ref_score_themes
    WHERE poids > 0
),
-- [etape:classement-du-theme]
     classes AS (
         SELECT v.legislature,
                v.acteur_uid,
                v.theme,
                RANK() OVER w_croissant - 1                                            AS moins_bons,
                RANK() OVER (PARTITION BY v.legislature, v.theme ORDER BY v.valeur DESC) AS rang,
                COUNT(*) OVER (PARTITION BY v.legislature, v.theme)                    AS effectif
         FROM mv_deputes_score_valeurs v
                  JOIN themes t ON t.theme = v.theme
         WHERE v.valeur IS NOT NULL
           AND v.base >= t.seuil
         WINDOW w_croissant AS (PARTITION BY v.legislature, v.theme ORDER BY v.valeur)
     )
-- [/etape:classement-du-theme]
SELECT v.legislature,
       v.acteur_uid,
       v.groupe_uid,
       v.theme,
       t.libelle,
       t.description,
       t.unite,
       ROUND(t.poids, 1)                          AS poids,
       ROUND(v.valeur, 2)                         AS valeur,
       v.base,
       c.moins_bons::numeric / GREATEST(c.effectif - 1, 1)     AS percentile,
       (c.moins_bons * 100 / GREATEST(c.effectif - 1, 1))::int AS score,
       c.rang::int                                AS rang,
       c.effectif::int                            AS effectif
FROM mv_deputes_score_valeurs v
         JOIN themes t ON t.theme = v.theme
         LEFT JOIN classes c
                   ON c.legislature = v.legislature
                       AND c.acteur_uid = v.acteur_uid
                       AND c.theme = v.theme;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_score_themes_uq ON agg_deputes_score_themes (legislature, acteur_uid, theme);
CREATE INDEX IF NOT EXISTS agg_deputes_score_themes_groupe_idx ON agg_deputes_score_themes (legislature, groupe_uid);
