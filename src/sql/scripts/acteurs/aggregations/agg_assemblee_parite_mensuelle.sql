-- ============================================================
-- VIEW : agg_assemblee_parite_mensuelle
-- ============================================================
-- Part des femmes à l'Assemblée au fil d'une législature : un point à son
-- premier jour, au 1er de chaque mois et à son dernier jour (aujourd'hui pour
-- celle en cours), et sa moyenne sur toute la législature.
--
-- Un député compte à partir de sa prise de fonction : la date de début d'un
-- mandat est souvent celle de l'élection générale, même pour un suppléant
-- arrivé des années plus tard ou un ministre qui reprend son siège.
--
-- pct_femmes_moyen : sur tous les jours, chaque député au prorata du temps
-- passé (jours de mandat des femmes / jours de mandat).
--
-- Clé : (legislature, date_point).
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_parite_mensuelle AS
WITH periods AS (
    SELECT pl.number AS legislature,
           pl.start_date,
           pcl.number IS NULL AS terminee,
           CASE WHEN pcl.number IS NULL THEN pl.end_date ELSE CURRENT_DATE END AS end_date
    FROM param_legislatures pl
             LEFT JOIN param_current_legislatures pcl ON pcl.number = pl.number
),
days AS (
    SELECT p.legislature, p.terminee, d::date AS day
    FROM periods p
             CROSS JOIN LATERAL generate_series(p.start_date, p.end_date, interval '1 day') AS d
),
per_day AS (
    SELECT d.legislature,
           d.terminee,
           d.day,
           COUNT(DISTINCT m.acteur_uid)::int                                      AS nb_deputes,
           COUNT(DISTINCT m.acteur_uid) FILTER (WHERE a.civilite = 'Mme')::int    AS nb_femmes
    FROM days d
             JOIN mandats m ON m.legislature = d.legislature
                 AND m.type_organe = 'ASSEMBLEE'
                 AND COALESCE(m.mandature_date_prise_fonction, m.date_debut) <= d.day
                 AND (m.date_fin IS NULL OR m.date_fin >= d.day)
             JOIN acteurs a ON a.uid = m.acteur_uid
    GROUP BY d.legislature, d.terminee, d.day
),
bounds AS (
    SELECT legislature,
           MIN(day) AS first_day,
           MAX(day) AS last_day,
           ROUND(100.0 * SUM(nb_femmes) / SUM(nb_deputes), 1) AS pct_femmes_moyen
    FROM per_day
    GROUP BY legislature
)
SELECT p.legislature,
       p.day                                              AS date_point,
       p.nb_deputes,
       p.nb_femmes,
       ROUND(100.0 * p.nb_femmes / p.nb_deputes, 1)       AS pct_femmes,
       b.pct_femmes_moyen,
       p.terminee
FROM per_day p
         JOIN bounds b ON b.legislature = p.legislature
WHERE p.day IN (b.first_day, b.last_day)
   OR EXTRACT(DAY FROM p.day) = 1;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_parite_mensuelle_uq ON agg_assemblee_parite_mensuelle (legislature, date_point);