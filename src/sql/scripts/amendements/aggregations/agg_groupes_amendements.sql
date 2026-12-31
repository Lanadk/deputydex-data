-- ============================================================
-- VIEW : agg_groupes_amendements
-- ============================================================
-- Amendements des membres de chaque groupe (groupe de l'auteur au dépôt).
-- en_rapporteur sépare ceux déposés comme rapporteur, au nom d'une
-- commission et bien plus souvent adoptés, de ceux déposés en son nom :
-- les deux ne se comparent pas. Ceux du Gouvernement ne comptent pas.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_amendements AS
SELECT
    v.legislature,
    v.cle AS groupe_uid,
    v.en_rapporteur,
    v.nb_deposes, v.nb_adoptes, v.nb_rejetes, v.nb_tombes, v.nb_non_soutenus,
    v.nb_retires, v.nb_irrecevables, v.nb_en_cours, v.taux_adoption
FROM mv_amendements_volumes v
WHERE v.niveau = 'groupe';

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_amendements_uq ON agg_groupes_amendements (legislature, en_rapporteur, groupe_uid);
