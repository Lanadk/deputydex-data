-- ============================================================
-- VIEW : agg_deputes_stats_votes
-- ============================================================
-- Synthèse des statistiques de vote d'un député, par législature
--
-- Logique :
--   - Agrège les positions de vote du député sur l'ensemble des
--     scrutins de la législature
--   - Calcule la fidélité au groupe : part des votes alignés avec
--     la position majoritaire du groupe, parmi les votes exprimés
--     (hors non-votants) sur les scrutins où le groupe a une
--     position majoritaire connue
--   - Calcule la participation : part des scrutins où le député a
--     exprimé une position (pour / contre / abstention, délégations
--     comprises), parmi les scrutins publics tenus pendant son mandat
--     où il pouvait voter.
--
-- Participation : l'open data ne liste, par scrutin, que les votants et
-- les non-votants déclarés — un député absent n'y figure pas. Le
-- dénominateur est donc reconstitué depuis les mandats ASSEMBLEE (prise
-- de fonction → fin de mandat, même règle que mv_deputes_presence_jour),
-- pas depuis ses lignes de vote (qui donneraient ~100 % à presque tous).
-- Les non-votants STATUTAIRES (cause_position : MG membre du
-- Gouvernement, PAN présidence de l'Assemblée, PSE présidence de séance)
-- ne pouvaient pas voter : retirés du dénominateur, pas comptés absents.
-- Un député en mandat sans aucune ligne de vote a une ligne (0 %).
--
-- Colonnes :
--   - depute_uid              : identifiant technique du député
--   - legislature             : législature (legislature_snapshot du scrutin)
--   - total_votes             : nombre total de votes enregistrés
--   - total_pour              : nombre de votes "pour"
--   - total_contre            : nombre de votes "contre"
--   - total_abstentions       : nombre de votes "abstention"
--   - total_non_votants       : nombre de "non votant"
--   - total_rebel             : nombre de votes en désaccord avec la
--                               position majoritaire du groupe
--   - taux_fidelite           : % de votes alignés avec le groupe
--   - taux_participation      : % de votes exprimés parmi les scrutins où il
--                               pouvait voter (voir ci-dessus)
--   - scrutins_mandat         : scrutins publics tenus pendant son mandat
--   - non_votants_statutaires : scrutins où il ne pouvait pas voter (MG, PAN, PSE)
--   - votes_exprimes          : pour + contre + abstention (délégations comprises)
--   - votes_par_delegation    : dont votes par délégation
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_stats_votes AS
WITH votes AS (
    SELECT
        vd.depute_id                                                                          AS depute_uid,
        s.legislature_snapshot                                                                AS legislature,

        COUNT(*)                                                                              AS total_votes,
        COUNT(*) FILTER (WHERE vd.position = 'pour')                                          AS total_pour,
        COUNT(*) FILTER (WHERE vd.position = 'contre')                                        AS total_contre,
        COUNT(*) FILTER (WHERE vd.position = 'abstention')                                    AS total_abstentions,
        COUNT(*) FILTER (WHERE vd.position = 'non_votant')                                    AS total_non_votants,
        COUNT(*) FILTER (WHERE sg.position_majoritaire IS NOT NULL
                            AND vd.position != sg.position_majoritaire
                            AND vd.position != 'non_votant')                                  AS total_rebel,

        ROUND(
            COUNT(*) FILTER (WHERE sg.position_majoritaire IS NOT NULL
                                AND vd.position = sg.position_majoritaire)
                * 100.0 / NULLIF(
                    COUNT(*) FILTER (WHERE sg.position_majoritaire IS NOT NULL
                                        AND vd.position != 'non_votant'), 0
                ), 1
        )                                                                                      AS taux_fidelite,

        COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention'))               AS votes_exprimes,
        COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                            AND vd.par_delegation)                                            AS votes_par_delegation,
        COUNT(*) FILTER (WHERE vd.position = 'non_votant'
                            AND vd.cause_position IN ('MG', 'PAN', 'PSE'))                    AS non_votants_statutaires
    FROM votes_deputes vd
             JOIN scrutins s
                  ON s.uid = vd.scrutin_uid
             LEFT JOIN scrutins_groupes sg
                       ON sg.scrutin_uid = vd.scrutin_uid
                           AND sg.groupe_id = vd.groupe_id
    GROUP BY
        vd.depute_id,
        s.legislature_snapshot
),
     mandats_depute AS (
         SELECT DISTINCT
             m.acteur_uid,
             m.legislature,
             COALESCE(m.mandature_date_prise_fonction, m.date_debut) AS debut,
             COALESCE(m.date_fin, 'infinity'::date)                  AS fin
         FROM mandats m
         WHERE m.type_organe = 'ASSEMBLEE'
     ),
     -- Scrutins publics de la législature tenus pendant le mandat (un scrutin
     -- compté une fois même si deux périodes de mandat se recouvrent).
     scrutins_mandat AS (
         SELECT md.acteur_uid AS depute_uid, md.legislature, COUNT(DISTINCT s.uid) AS scrutins_mandat
         FROM mandats_depute md
                  JOIN scrutins s
                       ON s.legislature_snapshot = md.legislature
                           AND s.date_scrutin BETWEEN md.debut AND md.fin
         GROUP BY md.acteur_uid, md.legislature
     )
SELECT
    COALESCE(v.depute_uid, sm.depute_uid)                                                     AS depute_uid,
    COALESCE(v.legislature, sm.legislature)                                                   AS legislature,
    COALESCE(v.total_votes, 0)                                                                AS total_votes,
    COALESCE(v.total_pour, 0)                                                                 AS total_pour,
    COALESCE(v.total_contre, 0)                                                               AS total_contre,
    COALESCE(v.total_abstentions, 0)                                                          AS total_abstentions,
    COALESCE(v.total_non_votants, 0)                                                          AS total_non_votants,
    COALESCE(v.total_rebel, 0)                                                                AS total_rebel,
    v.taux_fidelite,
    ROUND(COALESCE(v.votes_exprimes, 0) * 100.0
              / NULLIF(COALESCE(sm.scrutins_mandat, 0) - COALESCE(v.non_votants_statutaires, 0), 0), 1) AS taux_participation,
    COALESCE(sm.scrutins_mandat, 0)::int                                                      AS scrutins_mandat,
    COALESCE(v.non_votants_statutaires, 0)::int                                               AS non_votants_statutaires,
    COALESCE(v.votes_exprimes, 0)::int                                                        AS votes_exprimes,
    COALESCE(v.votes_par_delegation, 0)::int                                                  AS votes_par_delegation
FROM votes v
         FULL JOIN scrutins_mandat sm
                   ON sm.depute_uid = v.depute_uid
                       AND sm.legislature = v.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_stats_votes_uq ON agg_deputes_stats_votes (depute_uid, legislature);
