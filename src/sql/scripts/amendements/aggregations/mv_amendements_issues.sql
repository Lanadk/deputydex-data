-- ============================================================
-- VIEW : mv_amendements_issues
-- ============================================================
-- Une ligne par amendement et son issue : la règle, lue par les autres
-- vues du domaine.
--
-- Issue : son sort en discussion (adopté, rejeté, tombé, non soutenu,
-- retiré), sinon retiré ou irrecevable d'après son état, sinon en cours.
-- Les amendements effacés ne comptent pas.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_amendements_issues AS
SELECT
    a.uid,
    a.legislature_snapshot  AS legislature,
    a.type_auteur,
    a.acteur_uid,
    a.groupe_politique_ref  AS groupe_uid,
    a.texte_leg_ref,
    a.date_depot,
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
WHERE a.etat_libelle IS DISTINCT FROM 'effacé';

CREATE UNIQUE INDEX IF NOT EXISTS mv_amendements_issues_uq ON mv_amendements_issues (legislature, uid);