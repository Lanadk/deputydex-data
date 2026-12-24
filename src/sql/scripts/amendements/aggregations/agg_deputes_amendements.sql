-- ============================================================
-- VIEW : agg_deputes_amendements
-- ============================================================
-- Amendements dont chaque député·e est l'auteur. en_rapporteur sépare ceux
-- déposés comme rapporteur de ceux déposés en son nom : les deux ne se
-- comparent pas. groupe_uid : le groupe au dernier dépôt.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_amendements AS
SELECT
    v.legislature,
    v.cle                AS acteur_uid,
    v.en_rapporteur,
    v.dernier_groupe_uid AS groupe_uid,
    v.nb_deposes, v.nb_adoptes, v.nb_rejetes, v.nb_tombes, v.nb_non_soutenus,
    v.nb_retires, v.nb_irrecevables, v.nb_en_cours, v.taux_adoption
FROM mv_amendements_volumes v
WHERE v.niveau = 'depute';

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_amendements_uq ON agg_deputes_amendements (legislature, en_rapporteur, acteur_uid);
