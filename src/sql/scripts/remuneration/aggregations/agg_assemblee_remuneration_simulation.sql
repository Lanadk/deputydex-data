-- ============================================================
-- VIEW : agg_assemblee_remuneration_simulation
-- ============================================================
-- Synthèse par législature de la SIMULATION « retenue de l'art. 159 sur tous
-- les scrutins publics » (agg_deputes_remuneration_simulation), comparée à la
-- règle réelle (scrutins solennels).
--
-- Deux périmètres :
--   - Cas (député × session) : sessions terminées et d'au moins 10 votes
--     solennels pour le député, comme agg_assemblee_remuneration_seuil (une
--     session en cours n'a pas fini de compter ; sous 10 votes, un vote pèse
--     plus de 10 points). Base des parts et des nuages de points.
--   - Montants et députés concernés : toutes les sessions de la législature,
--     session en cours comprise (provisoire), comme agg_assemblee_remuneration.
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
    WHERE NOT s.session_en_cours
      AND s.votes_solennels >= 10
    GROUP BY s.legislature
),
     montants AS (
         SELECT s.legislature,
                COUNT(DISTINCT s.depute_uid) FILTER (WHERE s.fraction_retenue > 0)          AS nb_deputes_avec_retenue,
                COUNT(DISTINCT s.depute_uid) FILTER (WHERE s.fraction_retenue_simulee > 0)  AS nb_deputes_avec_retenue_simulee,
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
