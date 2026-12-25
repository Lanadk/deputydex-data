-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : mv_deputes_scrutins_solennels_sessions
-- ============================================================
-- Participation de chaque député aux scrutins publics SOLENNELS, par session,
-- et la retenue qui en découle sur son indemnité de fonction (Règlement de
-- l'AN, art. 159) :
--   - moins des 2/3 des scrutins solennels de la session : retenue d'un tiers
--     de l'indemnité de fonction pendant la durée de la session ;
--   - moins de la moitié : retenue doublée (deux tiers).
--
-- Règles :
--   - Scrutins solennels : type_scrutin_code = 'SPS'. Les motions de censure
--     (MOC) sont exclues : seuls les votes « pour » y sont enregistrés, les
--     autres députés passeraient pour absents.
--   - Session : du 1er octobre au 30 septembre (session ordinaire et sessions
--     extraordinaires de l'été qui la suivent). Une session à cheval sur deux
--     législatures a une ligne par législature. Approximation assumée
--     (décision du 2026-12-08) : au sens de l'art. 159, chaque session
--     extraordinaire est une session distincte, mais ses bornes (décrets de
--     convocation) ne figurent pas dans l'open data.
--   - Scrutins comptés : ceux tenus pendant le mandat du député (mandat
--     ASSEMBLEE, prise de fonction → fin de mandat).
--   - Participation : pour, contre ou abstention, délégations comprises (la
--     délégation est une excuse légale).
--   - Non-votants statutaires (cause_position MG membre du Gouvernement, PAN
--     présidence de l'Assemblée, PSE présidence de séance) : ne pouvaient pas
--     voter, retirés du dénominateur.
--   - Les autres excuses légales (maladie, mission…) ne figurent pas dans
--     l'open data : la retenue est une estimation maximale.
--   - Session en cours : calculée sur les scrutins tenus à ce jour ; palier
--     provisoire, déduit des montants (mv_deputes_remuneration_jour) seulement
--     à la fin de la session.
--
-- Colonnes :
--   - depute_uid, legislature, session_debut (1er octobre), session_libelle
--     (« 2025-2026 »), session_en_cours
--   - scrutins_solennels        : scrutins solennels tenus pendant son mandat
--   - non_votes_statutaires     : dont scrutins où il ne pouvait pas voter
--   - participations            : dont scrutins où il a voté (délégation comprise)
--   - taux_participation        : participations ÷ (scrutins − non-votes statutaires), en %
--   - fraction_retenue          : 0, 1/3 ou 2/3 de l'indemnité de fonction
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_deputes_scrutins_solennels_sessions AS
WITH mandats_depute AS (
    SELECT DISTINCT m.acteur_uid                                              AS depute_uid,
                    m.legislature,
                    COALESCE(m.mandature_date_prise_fonction, m.date_debut)   AS debut,
                    COALESCE(m.date_fin, 'infinity'::date)                    AS fin
    FROM mandats m
    WHERE m.type_organe = 'ASSEMBLEE'
),
     -- [etape:scrutins-solennels]
     solennels AS (
         SELECT s.uid,
                s.legislature_snapshot AS legislature,
                s.date_scrutin,
                make_date(CASE WHEN EXTRACT(MONTH FROM s.date_scrutin) >= 10
                                   THEN EXTRACT(YEAR FROM s.date_scrutin)::int
                               ELSE EXTRACT(YEAR FROM s.date_scrutin)::int - 1 END, 10, 1) AS session_debut
         FROM scrutins s
         WHERE s.type_scrutin_code = 'SPS'
           AND s.date_scrutin IS NOT NULL
     -- [/etape:scrutins-solennels]
     ),
     -- Un scrutin compté une fois même si deux périodes de mandat se recouvrent.
     eligibles AS (
         SELECT DISTINCT md.depute_uid, so.legislature, so.session_debut, so.uid AS scrutin_uid
         FROM solennels so
                  JOIN mandats_depute md
                       ON md.legislature = so.legislature
                           AND so.date_scrutin BETWEEN md.debut AND md.fin
     ),
     -- [etape:votes-par-depute]
     comptes AS (
         SELECT e.depute_uid,
                e.legislature,
                e.session_debut,
                COUNT(*)                                                                          AS scrutins_solennels,
                COUNT(*) FILTER (WHERE vd.position = 'non_votant'
                                    AND vd.cause_position IN ('MG', 'PAN', 'PSE'))                AS non_votes_statutaires,
                COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention'))           AS participations
         FROM eligibles e
                  LEFT JOIN LATERAL (SELECT v.position, v.cause_position
                                     FROM votes_deputes v
                                     WHERE v.scrutin_uid = e.scrutin_uid
                                       AND v.depute_id = e.depute_uid
                                     LIMIT 1) vd ON TRUE
         GROUP BY e.depute_uid, e.legislature, e.session_debut
     -- [/etape:votes-par-depute]
     )
SELECT c.depute_uid,
       c.legislature,
       c.session_debut,
       EXTRACT(YEAR FROM c.session_debut)::int || '-' || (EXTRACT(YEAR FROM c.session_debut)::int + 1) AS session_libelle,
       (CURRENT_DATE < (c.session_debut + INTERVAL '1 year')::date)                                     AS session_en_cours,
       c.scrutins_solennels::int                                                                         AS scrutins_solennels,
       c.non_votes_statutaires::int                                                                      AS non_votes_statutaires,
       c.participations::int                                                                             AS participations,
       ROUND(c.participations * 100.0 / NULLIF(c.scrutins_solennels - c.non_votes_statutaires, 0), 1)   AS taux_participation,
       -- [etape:retenue]
       CASE
           WHEN c.scrutins_solennels - c.non_votes_statutaires <= 0 THEN 0
           WHEN c.participations * 2 < c.scrutins_solennels - c.non_votes_statutaires THEN 2.0 / 3
           WHEN c.participations * 3 < (c.scrutins_solennels - c.non_votes_statutaires) * 2 THEN 1.0 / 3
           ELSE 0
           END::numeric                                                                                  AS fraction_retenue
       -- [/etape:retenue]
FROM comptes c;

CREATE UNIQUE INDEX IF NOT EXISTS mv_deputes_scrutins_solennels_sessions_uq
    ON mv_deputes_scrutins_solennels_sessions (depute_uid, legislature, session_debut);
