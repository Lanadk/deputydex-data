-- ============================================================
-- VIEW : agg_groupes_amendements
-- ============================================================
-- Amendements des membres de chaque groupe (groupe de l'auteur au dépôt).
-- en_rapporteur sépare ceux déposés comme rapporteur, au nom d'une
-- commission et bien plus souvent adoptés, de ceux déposés en son nom :
-- les deux ne se comparent pas. Ceux du Gouvernement ne comptent pas.
--
-- Issue d'un amendement : son sort en discussion (adopté, rejeté, tombé,
-- non soutenu, retiré), sinon retiré ou irrecevable d'après son état,
-- sinon en cours. Les amendements effacés ne comptent pas.
--   taux_adoption : adoptés ÷ amendements dont l'issue est connue, en %.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_amendements AS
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
    groupe_uid,
    (type_auteur = 'Rapporteur')                               AS en_rapporteur,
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
FROM issues
WHERE type_auteur IN ('Député', 'Rapporteur') AND groupe_uid IS NOT NULL
GROUP BY legislature, groupe_uid, (type_auteur = 'Rapporteur');

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_amendements_uq ON agg_groupes_amendements (legislature, en_rapporteur, groupe_uid);
