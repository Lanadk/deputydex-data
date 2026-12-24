-- ============================================================
-- VIEW : agg_assemblee_amendements_dossiers
-- ============================================================
-- Amendements par dossier législatif (rattaché par le texte amendé),
-- tous auteurs confondus, commission et séance.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_amendements_dossiers AS
SELECT
    v.legislature,
    v.cle          AS dossier_uid,
    dp.titre       AS dossier_titre,
    dp.legislature AS dossier_legislature,
    v.nb_deposes, v.nb_adoptes, v.nb_rejetes, v.nb_tombes, v.nb_non_soutenus,
    v.nb_retires, v.nb_irrecevables, v.nb_en_cours, v.taux_adoption
FROM mv_amendements_volumes v
         JOIN dossier_parlementaire dp ON dp.uid = v.cle
WHERE v.niveau = 'dossier';

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_amendements_dossiers_uq ON agg_assemblee_amendements_dossiers (legislature, dossier_uid);
