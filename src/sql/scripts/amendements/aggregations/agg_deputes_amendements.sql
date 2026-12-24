-- ============================================================
-- VIEW : agg_deputes_amendements
-- ============================================================
-- Amendements dont chaque député·e est l'auteur. en_rapporteur sépare ceux
-- déposés comme rapporteur de ceux déposés en son nom : les deux ne se
-- comparent pas. groupe_uid : le groupe au dernier dépôt.
--
-- Issue d'un amendement : voir mv_amendements_issues.
--   taux_adoption : adoptés ÷ amendements dont l'issue est connue, en %.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_amendements AS
SELECT
    legislature,
    acteur_uid,
    (type_auteur = 'Rapporteur')                               AS en_rapporteur,
    (array_agg(groupe_uid ORDER BY date_depot DESC NULLS LAST, uid DESC) FILTER (WHERE groupe_uid IS NOT NULL))[1] AS groupe_uid,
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
FROM mv_amendements_issues
WHERE type_auteur IN ('Député', 'Rapporteur') AND acteur_uid IS NOT NULL
GROUP BY legislature, acteur_uid, (type_auteur = 'Rapporteur');

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_amendements_uq ON agg_deputes_amendements (legislature, en_rapporteur, acteur_uid);
