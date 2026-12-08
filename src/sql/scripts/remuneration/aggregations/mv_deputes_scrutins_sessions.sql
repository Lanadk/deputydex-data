-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : mv_deputes_scrutins_sessions
-- ============================================================
-- SIMULATION : participation de chaque député à TOUS les scrutins publics de
-- l'Assemblée, par session, et la retenue qu'il aurait si la règle de
-- l'art. 159 (pensée pour les seuls scrutins solennels) s'appliquait à tous :
--   - moins des 2/3 des scrutins de la session : retenue d'un tiers de
--     l'indemnité de fonction ;
--   - moins de la moitié : retenue doublée (deux tiers).
-- Ce n'est pas une règle en vigueur : voir mv_deputes_scrutins_solennels_sessions
-- pour la retenue réelle.
--
-- Règles (les mêmes que mv_deputes_scrutins_solennels_sessions, hors périmètre) :
--   - Scrutins comptés : scrutins publics ordinaires et solennels votés à
--     l'Assemblée (type_scrutin_code SPO et SPS). Exclus : motions de censure
--     (MOC : seuls les votes « pour » y sont enregistrés) et Congrès (SSG).
--   - Session : du 1er octobre au 30 septembre ; une session à cheval sur deux
--     législatures a une ligne par législature.
--   - Scrutins tenus pendant le mandat du député (mandat ASSEMBLEE, prise de
--     fonction → fin de mandat).
--   - Participation : pour, contre ou abstention, délégations comprises.
--   - Non-votants statutaires (MG, PAN, PSE) : retirés du dénominateur.
--
-- Colonnes :
--   - depute_uid, legislature, session_debut (1er octobre), session_en_cours
--   - scrutins                  : scrutins publics tenus pendant son mandat
--   - non_votes_statutaires     : dont scrutins où il ne pouvait pas voter
--   - participations            : dont scrutins où il a voté (délégation comprise)
--   - taux_participation        : participations ÷ (scrutins − non-votes statutaires), en %
--   - fraction_retenue          : 0, 1/3 ou 2/3 de l'indemnité de fonction (simulée)
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_deputes_scrutins_sessions AS
WITH mandats_depute AS (
    SELECT DISTINCT m.acteur_uid                                              AS depute_uid,
                    m.legislature,
                    COALESCE(m.mandature_date_prise_fonction, m.date_debut)   AS debut,
                    COALESCE(m.date_fin, 'infinity'::date)                    AS fin
    FROM mandats m
    WHERE m.type_organe = 'ASSEMBLEE'
),
     scrutins_an AS (
         SELECT s.uid,
                s.legislature_snapshot AS legislature,
                s.date_scrutin,
                make_date(CASE WHEN EXTRACT(MONTH FROM s.date_scrutin) >= 10
                                   THEN EXTRACT(YEAR FROM s.date_scrutin)::int
                               ELSE EXTRACT(YEAR FROM s.date_scrutin)::int - 1 END, 10, 1) AS session_debut
         FROM scrutins s
         WHERE s.type_scrutin_code IN ('SPO', 'SPS')
           AND s.date_scrutin IS NOT NULL
     ),
     -- Un scrutin compté une fois même si deux périodes de mandat se recouvrent.
     eligibles AS (
         SELECT DISTINCT md.depute_uid, sa.legislature, sa.session_debut, sa.uid AS scrutin_uid
         FROM scrutins_an sa
                  JOIN mandats_depute md
                       ON md.legislature = sa.legislature
                           AND sa.date_scrutin BETWEEN md.debut AND md.fin
     ),
     comptes AS (
         SELECT e.depute_uid,
                e.legislature,
                e.session_debut,
                COUNT(*)                                                                          AS scrutins,
                COUNT(*) FILTER (WHERE vd.position = 'non_votant'
                                    AND vd.cause_position IN ('MG', 'PAN', 'PSE'))                AS non_votes_statutaires,
                COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention'))           AS participations
         FROM eligibles e
                  -- Au plus une ligne : votes_deputes est unique sur (scrutin_uid, depute_id).
                  LEFT JOIN votes_deputes vd
                            ON vd.scrutin_uid = e.scrutin_uid
                                AND vd.depute_id = e.depute_uid
         GROUP BY e.depute_uid, e.legislature, e.session_debut
     )
SELECT c.depute_uid,
       c.legislature,
       c.session_debut,
       (CURRENT_DATE < (c.session_debut + INTERVAL '1 year')::date)                                     AS session_en_cours,
       c.scrutins::int                                                                                   AS scrutins,
       c.non_votes_statutaires::int                                                                      AS non_votes_statutaires,
       c.participations::int                                                                             AS participations,
       ROUND(c.participations * 100.0 / NULLIF(c.scrutins - c.non_votes_statutaires, 0), 1)             AS taux_participation,
       CASE
           WHEN c.scrutins - c.non_votes_statutaires <= 0 THEN 0
           WHEN c.participations * 2 < c.scrutins - c.non_votes_statutaires THEN 2.0 / 3
           WHEN c.participations * 3 < (c.scrutins - c.non_votes_statutaires) * 2 THEN 1.0 / 3
           ELSE 0
           END::numeric                                                                                  AS fraction_retenue
FROM comptes c;

CREATE UNIQUE INDEX IF NOT EXISTS mv_deputes_scrutins_sessions_uq
    ON mv_deputes_scrutins_sessions (depute_uid, legislature, session_debut);
