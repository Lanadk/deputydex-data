-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_remuneration
-- ============================================================
-- Rémunération brute ESTIMÉE des députés d'un groupe, sur une législature.
-- Chaque jour de mandat compte pour le groupe du député CE JOUR-LÀ
-- (mv_deputes_remuneration_jour) ; les moyennes sont pondérées par le temps
-- passé dans le groupe (montant total ÷ mois-députés), pas des moyennes de
-- moyennes individuelles.
--
-- Colonnes :
--   - groupe_id, legislature, code, libelle
--   - nb_deputes                     : députés passés par le groupe
--   - mois_deputes                   : mois-députés (Σ 1 / jours du mois)
--   - brut_total, indemnites_speciales_total, retenues_total
--   - brut_mensuel_moyen             : brut d'un député du groupe, par mois, en moyenne
--   - indemnites_speciales_mensuelles_moyennes, retenue_mensuelle_moyenne
--   - nb_deputes_avec_retenue        : députés ayant eu une retenue dans le groupe
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_remuneration AS
SELECT j.groupe_id,
       j.legislature,
       rg.code,
       rg.libelle,
       COUNT(DISTINCT j.depute_uid)::int                                                     AS nb_deputes,
       ROUND(SUM(1.0 / j.jours_mois), 2)                                                     AS mois_deputes,
       ROUND(SUM(j.indemnite_base + j.indemnite_residence + j.indemnite_fonction
                     + j.indemnites_speciales - j.retenue_scrutins), 2)                      AS brut_total,
       ROUND(SUM(j.indemnites_speciales), 2)                                                 AS indemnites_speciales_total,
       ROUND(SUM(j.retenue_scrutins), 2)                                                     AS retenues_total,
       ROUND(SUM(j.indemnite_base + j.indemnite_residence + j.indemnite_fonction
                     + j.indemnites_speciales - j.retenue_scrutins) / SUM(1.0 / j.jours_mois), 2) AS brut_mensuel_moyen,
       ROUND(SUM(j.indemnites_speciales) / SUM(1.0 / j.jours_mois), 2)                       AS indemnites_speciales_mensuelles_moyennes,
       ROUND(SUM(j.retenue_scrutins) / SUM(1.0 / j.jours_mois), 2)                           AS retenue_mensuelle_moyenne,
       COUNT(DISTINCT j.depute_uid) FILTER (WHERE j.retenue_scrutins > 0)::int               AS nb_deputes_avec_retenue
FROM mv_deputes_remuneration_jour j
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = j.groupe_id
                       AND rg.groupe_legislature = j.legislature
WHERE j.groupe_id IS NOT NULL
GROUP BY j.groupe_id, j.legislature, rg.code, rg.libelle;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_remuneration_uq ON agg_groupes_remuneration (groupe_id, legislature);
