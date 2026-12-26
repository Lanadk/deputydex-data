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
WITH periodes AS (
    SELECT pl.number AS legislature,
           pl.start_date AS debut,
           pcl.number IS NULL AS terminee,
           CASE WHEN pcl.number IS NULL THEN pl.end_date ELSE CURRENT_DATE END AS fin
    FROM param_legislatures pl
             LEFT JOIN param_current_legislatures pcl ON pcl.number = pl.number
),
jours AS (
    SELECT p.legislature, p.terminee, j::date AS jour
    FROM periodes p
             CROSS JOIN LATERAL generate_series(p.debut, p.fin, interval '1 day') AS j
),
par_jour AS (
    SELECT j.legislature,
           j.terminee,
           j.jour,
           COUNT(DISTINCT m.acteur_uid)::int                                      AS nb_deputes,
           COUNT(DISTINCT m.acteur_uid) FILTER (WHERE a.civilite = 'Mme')::int    AS nb_femmes
    FROM jours j
             JOIN mandats m ON m.legislature = j.legislature
                 AND m.type_organe = 'ASSEMBLEE'
                 AND COALESCE(m.mandature_date_prise_fonction, m.date_debut) <= j.jour
                 AND (m.date_fin IS NULL OR m.date_fin >= j.jour)
             JOIN acteurs a ON a.uid = m.acteur_uid
    GROUP BY j.legislature, j.terminee, j.jour
),
bornes AS (
    SELECT legislature,
           MIN(jour) AS premier,
           MAX(jour) AS dernier,
           ROUND(100.0 * SUM(nb_femmes) / SUM(nb_deputes), 1) AS pct_femmes_moyen
    FROM par_jour
    GROUP BY legislature
)
SELECT p.legislature,
       p.jour                                             AS date_point,
       p.nb_deputes,
       p.nb_femmes,
       ROUND(100.0 * p.nb_femmes / p.nb_deputes, 1)       AS pct_femmes,
       b.pct_femmes_moyen,
       p.terminee
FROM par_jour p
         JOIN bornes b ON b.legislature = p.legislature
WHERE p.jour IN (b.premier, b.dernier)
   OR EXTRACT(DAY FROM p.jour) = 1;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_parite_mensuelle_uq ON agg_assemblee_parite_mensuelle (legislature, date_point);