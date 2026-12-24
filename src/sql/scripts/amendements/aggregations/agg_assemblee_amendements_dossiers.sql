-- ============================================================
-- VIEW : agg_assemblee_amendements_dossiers
-- ============================================================
-- Amendements par dossier législatif (rattaché par le texte amendé),
-- tous auteurs confondus, commission et séance.
--
-- Issue d'un amendement : voir mv_amendements_issues.
--   taux_adoption : adoptés ÷ amendements dont l'issue est connue, en %.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_amendements_dossiers AS
SELECT
    i.legislature,
    d.dossier_ref            AS dossier_uid,
    dp.titre                 AS dossier_titre,
    dp.legislature           AS dossier_legislature,
    COUNT(*)::int                                              AS nb_deposes,
    (COUNT(*) FILTER (WHERE issue = 'adopte'))::int            AS nb_adoptes,
    (COUNT(*) FILTER (WHERE issue = 'rejete'))::int            AS nb_rejetes,
    (COUNT(*) FILTER (WHERE issue = 'tombe'))::int             AS nb_tombes,
    (COUNT(*) FILTER (WHERE issue = 'non_soutenu'))::int       AS nb_non_soutenus,
    (COUNT(*) FILTER (WHERE issue = 'retire'))::int            AS nb_retires,
    (COUNT(*) FILTER (WHERE issue = 'irrecevable'))::int       AS nb_irrecevables,
    (COUNT(*) FILTER (WHERE issue = 'en_cours'))::int          AS nb_en_cours,
    COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE issue = 'adopte')
        / NULLIF(COUNT(*) FILTER (WHERE issue <> 'en_cours'), 0), 1), 0)::float8 AS taux_adoption
FROM mv_amendements_issues i
         JOIN documents_parlementaires d ON d.uid = i.texte_leg_ref
         JOIN dossier_parlementaire dp ON dp.uid = d.dossier_ref
GROUP BY i.legislature, d.dossier_ref, dp.titre, dp.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_amendements_dossiers_uq ON agg_assemblee_amendements_dossiers (legislature, dossier_uid);
