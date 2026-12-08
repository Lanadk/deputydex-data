-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_remuneration
-- ============================================================
-- Synthèse de la rémunération brute ESTIMÉE d'un député sur une législature
-- (mv_deputes_remuneration_jour) : cumul, moyenne mensuelle et montant
-- mensuel au dernier jour de mandat.
--
-- Colonnes :
--   - depute_uid, legislature
--   - groupe_id                     : groupe au dernier jour de mandat
--   - premier_jour, dernier_jour, en_mandat (dernier jour = aujourd'hui)
--   - jours_mandat, mois_mandat     : mois équivalents (Σ 1 / jours du mois)
--   - indemnite_parlementaire_total : base + résidence + fonction cumulées
--   - indemnites_speciales_total, retenues_total, brut_total
--   - brut_mensuel_moyen            : brut_total ÷ mois_mandat
--   - brut_annuel_moyen             : brut_mensuel_moyen × 12
--   - indemnite_base_mensuelle, indemnite_residence_mensuelle,
--     indemnite_fonction_mensuelle, indemnite_parlementaire_mensuelle,
--     indemnites_speciales_mensuelles, retenue_mensuelle, brut_mensuel :
--     montants mensuels au dernier jour
--   - fonctions_actuelles           : fonctions rémunérées au dernier jour
--   - fonctions_exercees            : fonctions rémunérées tenues sur la législature
--   - sessions_avec_retenue         : sessions terminées où une retenue s'applique
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_remuneration AS
WITH dernier AS (
    SELECT DISTINCT ON (j.depute_uid, j.legislature) j.*
    FROM mv_deputes_remuneration_jour j
    ORDER BY j.depute_uid, j.legislature, j.jour DESC
),
     cumuls AS (
         SELECT j.depute_uid,
                j.legislature,
                MIN(j.jour)                                                          AS premier_jour,
                COUNT(*)                                                             AS jours_mandat,
                SUM(1.0 / j.jours_mois)                                              AS mois_mandat,
                SUM(j.indemnite_base + j.indemnite_residence + j.indemnite_fonction) AS indemnite_parlementaire_total,
                SUM(j.indemnites_speciales)                                          AS indemnites_speciales_total,
                SUM(j.retenue_scrutins)                                              AS retenues_total
         FROM mv_deputes_remuneration_jour j
         GROUP BY j.depute_uid, j.legislature
     ),
     fonctions AS (
         SELECT j.depute_uid, j.legislature, array_agg(DISTINCT f ORDER BY f) AS fonctions_exercees
         FROM mv_deputes_remuneration_jour j
                  CROSS JOIN LATERAL unnest(j.fonctions) f
         GROUP BY j.depute_uid, j.legislature
     ),
     sessions AS (
         SELECT s.depute_uid, s.legislature, COUNT(*) FILTER (WHERE s.fraction_retenue > 0 AND NOT s.session_en_cours) AS sessions_avec_retenue
         FROM mv_deputes_scrutins_solennels_sessions s
         GROUP BY s.depute_uid, s.legislature
     )
SELECT c.depute_uid,
       c.legislature,
       d.groupe_id,
       c.premier_jour,
       d.jour                                                                                   AS dernier_jour,
       (d.jour = CURRENT_DATE)                                                                  AS en_mandat,
       c.jours_mandat::int                                                                      AS jours_mandat,
       ROUND(c.mois_mandat, 2)                                                                  AS mois_mandat,
       ROUND(c.indemnite_parlementaire_total, 2)                                                AS indemnite_parlementaire_total,
       ROUND(c.indemnites_speciales_total, 2)                                                   AS indemnites_speciales_total,
       ROUND(c.retenues_total, 2)                                                               AS retenues_total,
       ROUND(c.indemnite_parlementaire_total + c.indemnites_speciales_total - c.retenues_total, 2) AS brut_total,
       ROUND((c.indemnite_parlementaire_total + c.indemnites_speciales_total - c.retenues_total)
                 / NULLIF(c.mois_mandat, 0), 2)                                                 AS brut_mensuel_moyen,
       ROUND((c.indemnite_parlementaire_total + c.indemnites_speciales_total - c.retenues_total)
                 / NULLIF(c.mois_mandat, 0) * 12, 2)                                            AS brut_annuel_moyen,
       ROUND(d.indemnite_base * d.jours_mois, 2)                                                AS indemnite_base_mensuelle,
       ROUND(d.indemnite_residence * d.jours_mois, 2)                                           AS indemnite_residence_mensuelle,
       ROUND(d.indemnite_fonction * d.jours_mois, 2)                                            AS indemnite_fonction_mensuelle,
       ROUND((d.indemnite_base + d.indemnite_residence + d.indemnite_fonction) * d.jours_mois, 2) AS indemnite_parlementaire_mensuelle,
       ROUND(d.indemnites_speciales * d.jours_mois, 2)                                          AS indemnites_speciales_mensuelles,
       ROUND(d.retenue_scrutins * d.jours_mois, 2)                                              AS retenue_mensuelle,
       ROUND((d.indemnite_base + d.indemnite_residence + d.indemnite_fonction
                  + d.indemnites_speciales - d.retenue_scrutins) * d.jours_mois, 2)             AS brut_mensuel,
       d.fonctions                                                                              AS fonctions_actuelles,
       COALESCE(f.fonctions_exercees, ARRAY[]::varchar[])                                       AS fonctions_exercees,
       COALESCE(s.sessions_avec_retenue, 0)::int                                                AS sessions_avec_retenue
FROM cumuls c
         JOIN dernier d ON d.depute_uid = c.depute_uid AND d.legislature = c.legislature
         LEFT JOIN fonctions f ON f.depute_uid = c.depute_uid AND f.legislature = c.legislature
         LEFT JOIN sessions s ON s.depute_uid = c.depute_uid AND s.legislature = c.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_remuneration_uq ON agg_deputes_remuneration (depute_uid, legislature);
