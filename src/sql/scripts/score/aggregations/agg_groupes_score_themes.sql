-- ============================================================
-- VIEW : agg_groupes_score_themes
-- ============================================================
-- Score d'un groupe politique sur chaque thème du score d'activité,
-- par législature (détail du score de la fiche groupe), à partir des
-- scores de ses députés (agg_deputes_score_themes).
--
-- Logique :
--   - membres : députés dont c'est le groupe principal (le groupe où ils
--     ont passé le plus de jours de la législature)
--   - score, valeur : médianes des scores et des valeurs de ses membres
--     classés sur le thème ; score arrondi à l'entier inférieur
--   - rang : rang de la médiane des scores parmi les groupes de la
--     législature (1 = la plus haute, ex æquo au même rang)
--   - groupes : hors non-inscrits et groupes non référencés
--     (ref_groupes code NI… ou TBD) ; un groupe sans membre classé sur un
--     thème y a score, valeur et rang NULL
--   - classement : groupes d'au moins 15 membres (seuil de constitution
--     d'un groupe à l'Assemblée) ; en dessous, reste d'un groupe renommé
--     en cours de législature, avec score mais sans rang
--
-- Colonnes :
--   - legislature, groupe_uid, theme, libelle, description, unite, poids
--   - valeur      : médiane des valeurs des membres classés
--   - score       : médiane des scores des membres classés
--   - rang        : rang parmi les groupes classés sur le thème
--   - effectif    : nombre de groupes classés sur le thème
--   - nb_deputes  : membres classés sur le thème
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_score_themes AS
WITH membres AS (
    SELECT t.*
    FROM agg_deputes_score_themes t
             JOIN ref_groupes rg
                  ON rg.groupe_id = t.groupe_uid
                      AND rg.groupe_legislature = t.legislature
    WHERE rg.code <> 'TBD'
      AND rg.code NOT LIKE 'NI%'
),
     groupes AS (
         SELECT legislature,
                groupe_uid,
                theme,
                libelle,
                description,
                unite,
                poids,
                PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY valeur) FILTER (WHERE score IS NOT NULL) AS valeur,
                PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY score) FILTER (WHERE score IS NOT NULL)  AS score,
                COUNT(*) FILTER (WHERE score IS NOT NULL)                                       AS nb_deputes,
                COUNT(*)                                                                        AS nb_membres
         FROM membres
         GROUP BY legislature, groupe_uid, theme, libelle, description, unite, poids
     ),
     classes AS (
         SELECT legislature,
                groupe_uid,
                theme,
                RANK() OVER (PARTITION BY legislature, theme ORDER BY score DESC) AS rang,
                COUNT(*) OVER (PARTITION BY legislature, theme)                 AS effectif
         FROM groupes
         WHERE score IS NOT NULL
           AND nb_membres >= 15
     )
SELECT g.legislature,
       g.groupe_uid,
       g.theme,
       g.libelle,
       g.description,
       g.unite,
       g.poids,
       ROUND(g.valeur::numeric, 2) AS valeur,
       FLOOR(g.score)::int         AS score,
       c.rang::int                 AS rang,
       c.effectif::int             AS effectif,
       g.nb_deputes::int           AS nb_deputes
FROM groupes g
         LEFT JOIN classes c
                   ON c.legislature = g.legislature
                       AND c.groupe_uid = g.groupe_uid
                       AND c.theme = g.theme;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_score_themes_uq ON agg_groupes_score_themes (legislature, groupe_uid, theme);
