-- ============================================================
-- VIEW : agg_assemblee_amendements
-- ============================================================
-- Amendements d'une législature, tous auteurs confondus.
--
-- Issue d'un amendement : voir mv_amendements_issues.
--   taux_adoption : adoptés ÷ amendements dont l'issue est connue, en %.
--
-- Colonnes : legislature, les volumes par issue, taux_adoption, et la
-- répartition par auteur (député en son nom, rapporteur, Gouvernement)
-- avec le taux d'adoption de chacun.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_amendements AS
SELECT
    legislature,
    COUNT(*)::int                                              AS nb_deposes,
    (COUNT(*) FILTER (WHERE issue = 'adopte'))::int            AS nb_adoptes,
    (COUNT(*) FILTER (WHERE issue = 'rejete'))::int            AS nb_rejetes,
    (COUNT(*) FILTER (WHERE issue = 'tombe'))::int             AS nb_tombes,
    (COUNT(*) FILTER (WHERE issue = 'non_soutenu'))::int       AS nb_non_soutenus,
    (COUNT(*) FILTER (WHERE issue = 'retire'))::int            AS nb_retires,
    (COUNT(*) FILTER (WHERE issue = 'irrecevable'))::int       AS nb_irrecevables,
    (COUNT(*) FILTER (WHERE issue = 'en_cours'))::int          AS nb_en_cours,
    COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE issue = 'adopte')
        / NULLIF(COUNT(*) FILTER (WHERE issue <> 'en_cours'), 0), 1), 0)::float8 AS taux_adoption,
    (COUNT(*) FILTER (WHERE type_auteur = 'Député'))::int       AS nb_par_deputes,
    (COUNT(*) FILTER (WHERE type_auteur = 'Rapporteur'))::int   AS nb_par_rapporteurs,
    (COUNT(*) FILTER (WHERE type_auteur = 'Gouvernement'))::int AS nb_par_gouvernement,
    COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE type_auteur = 'Député' AND issue = 'adopte')
        / NULLIF(COUNT(*) FILTER (WHERE type_auteur = 'Député' AND issue <> 'en_cours'), 0), 1), 0)::float8 AS taux_adoption_deputes,
    COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE type_auteur = 'Rapporteur' AND issue = 'adopte')
        / NULLIF(COUNT(*) FILTER (WHERE type_auteur = 'Rapporteur' AND issue <> 'en_cours'), 0), 1), 0)::float8 AS taux_adoption_rapporteurs,
    COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE type_auteur = 'Gouvernement' AND issue = 'adopte')
        / NULLIF(COUNT(*) FILTER (WHERE type_auteur = 'Gouvernement' AND issue <> 'en_cours'), 0), 1), 0)::float8 AS taux_adoption_gouvernement
FROM mv_amendements_issues
GROUP BY legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_amendements_uq ON agg_assemblee_amendements (legislature);
