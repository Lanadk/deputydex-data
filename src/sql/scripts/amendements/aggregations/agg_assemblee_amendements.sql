-- ============================================================
-- VIEW : agg_assemblee_amendements
-- ============================================================
-- Amendements d'une législature, tous auteurs confondus, et la répartition
-- par auteur (député en son nom, rapporteur, Gouvernement) avec le taux
-- d'adoption de chacun.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_amendements AS
SELECT
    v.legislature,
    v.nb_deposes, v.nb_adoptes, v.nb_rejetes, v.nb_tombes, v.nb_non_soutenus,
    v.nb_retires, v.nb_irrecevables, v.nb_en_cours, v.taux_adoption,
    COALESCE(dep.nb_deposes, 0)                  AS nb_par_deputes,
    COALESCE(rap.nb_deposes, 0)                  AS nb_par_rapporteurs,
    COALESCE(gvt.nb_deposes, 0)                  AS nb_par_gouvernement,
    COALESCE(dep.taux_adoption, 0)::float8       AS taux_adoption_deputes,
    COALESCE(rap.taux_adoption, 0)::float8       AS taux_adoption_rapporteurs,
    COALESCE(gvt.taux_adoption, 0)::float8       AS taux_adoption_gouvernement
FROM mv_amendements_volumes v
         LEFT JOIN mv_amendements_volumes dep
                   ON dep.legislature = v.legislature AND dep.niveau = 'auteur' AND dep.cle = 'Député'
         LEFT JOIN mv_amendements_volumes rap
                   ON rap.legislature = v.legislature AND rap.niveau = 'auteur' AND rap.cle = 'Rapporteur'
         LEFT JOIN mv_amendements_volumes gvt
                   ON gvt.legislature = v.legislature AND gvt.niveau = 'auteur' AND gvt.cle = 'Gouvernement'
WHERE v.niveau = 'assemblee';

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_amendements_uq ON agg_assemblee_amendements (legislature);
