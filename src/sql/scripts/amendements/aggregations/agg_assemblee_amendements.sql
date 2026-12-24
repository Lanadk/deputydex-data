-- ============================================================
-- VIEW : agg_assemblee_amendements
-- ============================================================
-- Amendements d'une législature, tous auteurs confondus.
--
-- Issue d'un amendement : son sort en discussion (adopté, rejeté, tombé,
-- non soutenu, retiré), sinon retiré ou irrecevable d'après son état,
-- sinon en cours. Les amendements effacés ne comptent pas.
--   taux_adoption : adoptés ÷ amendements dont l'issue est connue, en %.
--
-- Colonnes : legislature, les volumes par issue, taux_adoption, et la
-- répartition par auteur (député en son nom, rapporteur, Gouvernement)
-- avec le taux d'adoption de chacun.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_amendements AS
WITH issues AS (
    SELECT
        a.uid,
        a.legislature_snapshot AS legislature,
        a.type_auteur,
        a.acteur_uid,
        a.groupe_politique_ref AS groupe_uid,
        a.texte_leg_ref,
        CASE
            WHEN a.sort = 'Adopté' THEN 'adopte'
            WHEN a.sort = 'Rejeté' THEN 'rejete'
            WHEN a.sort = 'Tombé' THEN 'tombe'
            WHEN a.sort = 'Non soutenu' THEN 'non_soutenu'
            WHEN a.sort = 'Retiré' OR a.etat_libelle = 'Retiré' THEN 'retire'
            WHEN a.etat_libelle LIKE 'Irrecevable%' THEN 'irrecevable'
            ELSE 'en_cours'
        END AS issue
    FROM amendements a
    WHERE a.etat_libelle IS DISTINCT FROM 'effacé'
)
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
FROM issues
GROUP BY legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_amendements_uq ON agg_assemblee_amendements (legislature);
