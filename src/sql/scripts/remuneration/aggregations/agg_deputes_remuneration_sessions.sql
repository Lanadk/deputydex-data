-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_remuneration_sessions
-- ============================================================
-- Par député et par session (1er octobre → 30 septembre) : participation aux
-- scrutins solennels (mv_deputes_scrutins_solennels_sessions), palier de
-- retenue (art. 159) et montant retenu sur ses jours de mandat de la session
-- (mv_deputes_remuneration_jour). Une session où il était en mandat sans aucun
-- scrutin solennel a une ligne, sans retenue.
--
-- Colonnes :
--   - depute_uid, legislature, session_debut, session_libelle, session_en_cours
--   - jours_mandat              : jours de mandat dans la session
--   - scrutins_solennels, non_votes_statutaires, participations, taux_participation
--   - fraction_retenue          : 0, 1/3 ou 2/3 de l'indemnité de fonction
--   - retenue_scrutins          : montant retenu sur la session, en euros
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_remuneration_sessions AS
WITH jours AS (
    SELECT j.depute_uid,
           j.legislature,
           j.session_debut,
           COUNT(*)              AS jours_mandat,
           SUM(j.retenue_scrutins) AS retenue_scrutins
    FROM mv_deputes_remuneration_jour j
    GROUP BY j.depute_uid, j.legislature, j.session_debut
)
SELECT j.depute_uid,
       j.legislature,
       j.session_debut,
       EXTRACT(YEAR FROM j.session_debut)::int || '-' || (EXTRACT(YEAR FROM j.session_debut)::int + 1) AS session_libelle,
       (CURRENT_DATE < (j.session_debut + INTERVAL '1 year')::date)                                     AS session_en_cours,
       j.jours_mandat::int                                                                               AS jours_mandat,
       COALESCE(ss.scrutins_solennels, 0)                                                                AS scrutins_solennels,
       COALESCE(ss.non_votes_statutaires, 0)                                                             AS non_votes_statutaires,
       COALESCE(ss.participations, 0)                                                                    AS participations,
       ss.taux_participation,
       COALESCE(ss.fraction_retenue, 0)                                                                  AS fraction_retenue,
       ROUND(j.retenue_scrutins, 2)                                                                      AS retenue_scrutins
FROM jours j
         LEFT JOIN mv_deputes_scrutins_solennels_sessions ss
                   ON ss.depute_uid = j.depute_uid
                       AND ss.legislature = j.legislature
                       AND ss.session_debut = j.session_debut;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_remuneration_sessions_uq
    ON agg_deputes_remuneration_sessions (depute_uid, legislature, session_debut);
