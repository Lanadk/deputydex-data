-- ============================================================
-- VIEW : mv_amendements_volumes
-- ============================================================
-- Les volumes par issue, calculés une fois pour tous les regroupements lus
-- par les vues agg_*. Un amendement compte dans chaque niveau qui le concerne :
--   - assemblee : tous les amendements (cle vide)
--   - auteur    : par type d'auteur
--   - groupe    : par groupe, député·es et rapporteurs
--   - depute    : par auteur, député·es et rapporteurs
--   - dossier   : par dossier du texte amendé
-- en_rapporteur sépare les rôles pour les niveaux groupe et depute.
--   taux_adoption : adoptés ÷ amendements dont l'issue est connue, en %.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_amendements_volumes AS
SELECT
    i.legislature,
    k.niveau,
    k.cle,
    k.en_rapporteur,
    (array_agg(i.groupe_uid ORDER BY i.date_depot DESC NULLS LAST, i.uid DESC)
        FILTER (WHERE i.groupe_uid IS NOT NULL))[1]            AS dernier_groupe_uid,
    COUNT(*)::int                                              AS nb_deposes,
    (COUNT(*) FILTER (WHERE i.issue = 'adopte'))::int          AS nb_adoptes,
    (COUNT(*) FILTER (WHERE i.issue = 'rejete'))::int          AS nb_rejetes,
    (COUNT(*) FILTER (WHERE i.issue = 'tombe'))::int           AS nb_tombes,
    (COUNT(*) FILTER (WHERE i.issue = 'non_soutenu'))::int     AS nb_non_soutenus,
    (COUNT(*) FILTER (WHERE i.issue = 'retire'))::int          AS nb_retires,
    (COUNT(*) FILTER (WHERE i.issue = 'irrecevable'))::int     AS nb_irrecevables,
    (COUNT(*) FILTER (WHERE i.issue = 'en_cours'))::int        AS nb_en_cours,
    COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE i.issue = 'adopte')
        / NULLIF(COUNT(*) FILTER (WHERE i.issue <> 'en_cours'), 0), 1), 0)::float8 AS taux_adoption
FROM mv_amendements_issues i
         LEFT JOIN documents_parlementaires d ON d.uid = i.texte_leg_ref
         CROSS JOIN LATERAL (SELECT i.type_auteur IN ('Député', 'Rapporteur')  AS elu,
                                    i.type_auteur = 'Rapporteur'               AS rapporteur) r
         CROSS JOIN LATERAL (VALUES
    ('assemblee', '', FALSE),
    ('auteur', i.type_auteur::text, FALSE),
    ('groupe', CASE WHEN r.elu THEN i.groupe_uid::text END, r.rapporteur),
    ('depute', CASE WHEN r.elu THEN i.acteur_uid::text END, r.rapporteur),
    ('dossier', d.dossier_ref::text, FALSE)
    ) AS k(niveau, cle, en_rapporteur)
WHERE k.cle IS NOT NULL
GROUP BY i.legislature, k.niveau, k.cle, k.en_rapporteur;

CREATE UNIQUE INDEX IF NOT EXISTS mv_amendements_volumes_uq ON mv_amendements_volumes (legislature, niveau, cle, en_rapporteur);
