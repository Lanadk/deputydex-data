-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_remuneration_simulation
-- ============================================================
-- Par député et par session : la retenue réelle de l'art. 159 (scrutins
-- solennels, agg_deputes_remuneration_sessions) à côté de la retenue SIMULÉE
-- si la même règle s'appliquait à tous les scrutins publics
-- (mv_deputes_scrutins_sessions). Montant simulé : même calcul que le réel,
-- fraction simulée × indemnité de fonction de ses jours de mandat de la
-- session (mv_deputes_remuneration_jour).
--
-- Colonnes :
--   - depute_uid, legislature, session_debut, session_libelle, session_en_cours
--   - jours_mandat              : jours de mandat dans la session
--   - votes_solennels           : scrutins solennels où il pouvait voter
--   - participations_solennels  : dont scrutins où il a voté
--   - taux_solennels            : en %, NULL sans scrutin solennel
--   - fraction_retenue          : retenue réelle, 0, 1/3 ou 2/3 de l'indemnité de fonction
--   - retenue_scrutins          : montant réel retenu sur la session, en euros
--   - votes                     : scrutins publics (tous) où il pouvait voter
--   - participations            : dont scrutins où il a voté
--   - taux_participation        : en %, NULL sans scrutin
--   - fraction_retenue_simulee  : 0, 1/3 ou 2/3
--   - retenue_simulee           : montant simulé sur la session, en euros ; 0 tant que
--                                 la session est en cours, comme la retenue réelle
--   - perimetre_seuil           : session terminée et au moins 10 votes solennels
--                                 (périmètre de agg_assemblee_remuneration_seuil : une session
--                                 en cours n'a pas fini de compter ; sous 10 votes, un vote pèse
--                                 plus de 10 points)
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_remuneration_simulation AS
WITH fonction AS (
    SELECT j.depute_uid,
           j.legislature,
           j.session_debut,
           SUM(j.indemnite_fonction) AS indemnite_fonction
    FROM mv_deputes_remuneration_jour j
    GROUP BY j.depute_uid, j.legislature, j.session_debut
)
SELECT r.depute_uid,
       r.legislature,
       r.session_debut,
       r.session_libelle,
       r.session_en_cours,
       r.jours_mandat,
       (r.scrutins_solennels - r.non_votes_statutaires)::int                             AS votes_solennels,
       r.participations                                                                   AS participations_solennels,
       r.taux_participation                                                               AS taux_solennels,
       r.fraction_retenue,
       r.retenue_scrutins,
       COALESCE(s.scrutins - s.non_votes_statutaires, 0)::int                            AS votes,
       COALESCE(s.participations, 0)                                                      AS participations,
       s.taux_participation,
       COALESCE(s.fraction_retenue, 0)                                                    AS fraction_retenue_simulee,
       CASE WHEN r.session_en_cours THEN 0
            ELSE ROUND(f.indemnite_fonction * COALESCE(s.fraction_retenue, 0), 2) END     AS retenue_simulee,
       (NOT r.session_en_cours AND r.scrutins_solennels - r.non_votes_statutaires >= 10) AS perimetre_seuil
FROM agg_deputes_remuneration_sessions r
         JOIN fonction f
              ON f.depute_uid = r.depute_uid
                  AND f.legislature = r.legislature
                  AND f.session_debut = r.session_debut
         LEFT JOIN mv_deputes_scrutins_sessions s
                   ON s.depute_uid = r.depute_uid
                       AND s.legislature = r.legislature
                       AND s.session_debut = r.session_debut;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_remuneration_simulation_uq
    ON agg_deputes_remuneration_simulation (depute_uid, legislature, session_debut);
CREATE INDEX IF NOT EXISTS agg_deputes_remuneration_simulation_legislature_idx
    ON agg_deputes_remuneration_simulation (legislature);
