-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_remuneration
-- ============================================================
-- Rémunération brute ESTIMÉE de l'ensemble des députés, par législature :
-- moyennes pondérées par le temps de mandat (mv_deputes_remuneration_jour)
-- et répartition des moyennes mensuelles individuelles (agg_deputes_remuneration).
--
-- Colonnes :
--   - legislature, nb_deputes, mois_deputes
--   - brut_total, indemnites_speciales_total, retenues_total
--   - brut_mensuel_moyen, retenue_mensuelle_moyenne (pondérés par mois-députés)
--   - brut_mensuel_min, brut_mensuel_median, brut_mensuel_max : sur les
--     brut_mensuel_moyen individuels
--   - nb_deputes_avec_retenue, nb_deputes_avec_fonction
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_remuneration AS
WITH jours AS (
    SELECT j.legislature,
           COUNT(DISTINCT j.depute_uid)                                                AS nb_deputes,
           SUM(1.0 / j.jours_mois)                                                     AS mois_deputes,
           SUM(j.indemnite_base + j.indemnite_residence + j.indemnite_fonction
                   + j.indemnites_speciales - j.retenue_scrutins)                      AS brut_total,
           SUM(j.indemnites_speciales)                                                 AS indemnites_speciales_total,
           SUM(j.retenue_scrutins)                                                     AS retenues_total,
           COUNT(DISTINCT j.depute_uid) FILTER (WHERE j.retenue_scrutins > 0)          AS nb_deputes_avec_retenue,
           COUNT(DISTINCT j.depute_uid) FILTER (WHERE j.indemnites_speciales > 0)      AS nb_deputes_avec_fonction
    FROM mv_deputes_remuneration_jour j
    GROUP BY j.legislature
),
     individus AS (
         SELECT d.legislature,
                MIN(d.brut_mensuel_moyen)                                              AS brut_mensuel_min,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY d.brut_mensuel_moyen)      AS brut_mensuel_median,
                MAX(d.brut_mensuel_moyen)                                              AS brut_mensuel_max
         FROM agg_deputes_remuneration d
         GROUP BY d.legislature
     )
SELECT j.legislature,
       j.nb_deputes::int                                          AS nb_deputes,
       ROUND(j.mois_deputes, 2)                                   AS mois_deputes,
       ROUND(j.brut_total, 2)                                     AS brut_total,
       ROUND(j.indemnites_speciales_total, 2)                     AS indemnites_speciales_total,
       ROUND(j.retenues_total, 2)                                 AS retenues_total,
       ROUND(j.brut_total / j.mois_deputes, 2)                    AS brut_mensuel_moyen,
       ROUND(j.retenues_total / j.mois_deputes, 2)                AS retenue_mensuelle_moyenne,
       ROUND(i.brut_mensuel_min, 2)                               AS brut_mensuel_min,
       ROUND(i.brut_mensuel_median::numeric, 2)                   AS brut_mensuel_median,
       ROUND(i.brut_mensuel_max, 2)                               AS brut_mensuel_max,
       j.nb_deputes_avec_retenue::int                             AS nb_deputes_avec_retenue,
       j.nb_deputes_avec_fonction::int                            AS nb_deputes_avec_fonction
FROM jours j
         JOIN individus i ON i.legislature = j.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_remuneration_uq ON agg_assemblee_remuneration (legislature);
