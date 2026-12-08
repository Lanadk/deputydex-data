-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_remuneration_simulation
-- ============================================================
-- Synthèse par législature de la SIMULATION « retenue de l'art. 159 sur tous
-- les scrutins publics » (agg_deputes_remuneration_simulation), comparée à la
-- règle réelle (scrutins solennels).
--
-- Deux périmètres :
--   - Cas (député × session) : perimetre_seuil de agg_deputes_remuneration_simulation
--     (sessions terminées, au moins 10 votes solennels). Base des parts et des nuages de points.
--   - Montants et députés concernés : sessions terminées de la législature
--     (la retenue n'est déduite qu'en fin de session, réelle comme simulée).
--
-- Colonnes :
--   - legislature
--   - nb_cas                          : députés × sessions du périmètre « cas »
--   - nb_cas_retenue, nb_cas_retenue_deux_tiers                   : règle réelle
--   - nb_cas_retenue_simulee, nb_cas_retenue_deux_tiers_simulee   : simulation
--   - taux_solennels_moyen, taux_participation_moyen : participation moyenne des cas, en %
--   - nb_deputes_avec_retenue, nb_deputes_avec_retenue_simulee : au moins une session avec retenue
--   - retenues_total, retenues_simulees_total : montants sur la législature, en euros
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_remuneration_simulation AS
WITH cas AS (
    SELECT s.legislature,
           COUNT(*)                                                       AS nb_cas,
           COUNT(*) FILTER (WHERE s.fraction_retenue > 0)                 AS nb_cas_retenue,
           COUNT(*) FILTER (WHERE s.fraction_retenue > 0.5)               AS nb_cas_retenue_deux_tiers,
           COUNT(*) FILTER (WHERE s.fraction_retenue_simulee > 0)         AS nb_cas_retenue_simulee,
           COUNT(*) FILTER (WHERE s.fraction_retenue_simulee > 0.5)       AS nb_cas_retenue_deux_tiers_simulee,
           ROUND(AVG(s.taux_solennels), 1)                                AS taux_solennels_moyen,
           ROUND(AVG(s.taux_participation), 1)                            AS taux_participation_moyen
    FROM agg_deputes_remuneration_simulation s
    WHERE s.perimetre_seuil
    GROUP BY s.legislature
),
     montants AS (
         SELECT s.legislature,
                COUNT(DISTINCT s.depute_uid) FILTER (WHERE s.fraction_retenue > 0 AND NOT s.session_en_cours)         AS nb_deputes_avec_retenue,
                COUNT(DISTINCT s.depute_uid) FILTER (WHERE s.fraction_retenue_simulee > 0 AND NOT s.session_en_cours) AS nb_deputes_avec_retenue_simulee,
                ROUND(SUM(s.retenue_scrutins), 2)                                           AS retenues_total,
                ROUND(SUM(s.retenue_simulee), 2)                                            AS retenues_simulees_total
         FROM agg_deputes_remuneration_simulation s
         GROUP BY s.legislature
     )
SELECT m.legislature,
       COALESCE(c.nb_cas, 0)::int                              AS nb_cas,
       COALESCE(c.nb_cas_retenue, 0)::int                      AS nb_cas_retenue,
       COALESCE(c.nb_cas_retenue_deux_tiers, 0)::int           AS nb_cas_retenue_deux_tiers,
       COALESCE(c.nb_cas_retenue_simulee, 0)::int              AS nb_cas_retenue_simulee,
       COALESCE(c.nb_cas_retenue_deux_tiers_simulee, 0)::int   AS nb_cas_retenue_deux_tiers_simulee,
       c.taux_solennels_moyen,
       c.taux_participation_moyen,
       m.nb_deputes_avec_retenue::int                          AS nb_deputes_avec_retenue,
       m.nb_deputes_avec_retenue_simulee::int                  AS nb_deputes_avec_retenue_simulee,
       m.retenues_total,
       m.retenues_simulees_total
FROM montants m
         LEFT JOIN cas c ON c.legislature = m.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_remuneration_simulation_uq
    ON agg_assemblee_remuneration_simulation (legislature);
