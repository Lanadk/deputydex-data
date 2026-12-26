-- OK VALIDE (2026-12-26, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_stats_votes
-- ============================================================
-- Synthèse des statistiques de vote d'un député, par législature
--
-- Logique :
--   - Agrège les positions de vote du député sur l'ensemble des
--     scrutins de la législature (total_*, censures comprises)
--   - Calcule la fidélité au groupe : part des votes exprimés identiques à
--     la position du groupe, sur les scrutins où la comparaison a un sens
--     (position_reference de mv_scrutins_groupes_positions : position
--     recalculée depuis les décomptes, scrutins ordinaires et solennels, au
--     moins 5 votants dans le groupe, ni égalité ni non-inscrits). NULL pour
--     un député sans aucun vote comparable
--   - Calcule la participation : part des scrutins où le député a
--     exprimé une position (pour / contre / abstention, délégations
--     comprises), parmi les scrutins publics où il pouvait voter.
--
-- Participation (mêmes règles que la participation de la présence,
-- mv_deputes_presence_jour, et que agg_groupes_stats_participation_*) :
--   - l'open data ne liste, par scrutin, que les votants et les
--     non-votants déclarés : un député absent n'y figure pas. Les
--     scrutins attendus sont donc reconstitués depuis les mandats
--     ASSEMBLEE (prise de fonction → fin de mandat), pas depuis ses
--     lignes de vote (qui donneraient ~100 % à presque tous) ;
--   - fonctions au Gouvernement : un député nommé ministre pendant son
--     mandat n'est plus attendu de sa nomination à la fin de ses
--     fonctions (sans date de fin : jusqu'à la fin du mandat). Il l'est
--     de nouveau s'il quitte le Gouvernement avant de perdre son siège
--     (un mois après la nomination, art. LO 153 du code électoral) ;
--   - motions de censure (type_scrutin_code = 'MOC') exclues : seuls les
--     « pour » sont enregistrés, ne pas la voter n'est pas une absence ;
--   - non-votants STATUTAIRES (cause_position : MG membre du
--     Gouvernement, PAN présidence de l'Assemblée, PSE présidence de
--     séance) : ne pouvaient pas voter, retirés du dénominateur ;
--   - un vote sur un scrutin hors de ces scrutins attendus (hors
--     mandat) ne compte pas ;
--   - un député en mandat sans aucune ligne de vote a une ligne (0 %).
--
-- Colonnes :
--   - depute_uid              : identifiant technique du député
--   - legislature             : législature (legislature_snapshot du scrutin)
--   - total_votes             : nombre total de votes enregistrés
--   - total_pour              : nombre de votes "pour"
--   - total_contre            : nombre de votes "contre"
--   - total_abstentions       : nombre de votes "abstention"
--   - total_non_votants       : nombre de "non votant"
--   - total_rebel             : votes comparables différents de la position
--                               de son groupe
--   - taux_fidelite           : % de votes comparables identiques à elle
--   - taux_participation      : votes_exprimes / (scrutins_mandat − non_votants_statutaires)
--   - scrutins_mandat         : scrutins attendus (voir ci-dessus : mandat, hors
--                               Gouvernement, hors censure)
--   - non_votants_statutaires : dont scrutins où il ne pouvait pas voter (MG, PAN, PSE)
--   - votes_exprimes          : pour + contre + abstention sur ces scrutins
--                               (délégations comprises)
--   - votes_par_delegation    : dont votes par délégation
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_stats_votes AS
WITH votes AS (
    SELECT
        vd.depute_id                                                                          AS depute_uid,
        s.legislature_snapshot                                                                AS legislature,

        -- [etape:votes-par-position]
        COUNT(*)                                                                              AS total_votes,
        COUNT(*) FILTER (WHERE vd.position = 'pour')                                          AS total_pour,
        COUNT(*) FILTER (WHERE vd.position = 'contre')                                        AS total_contre,
        COUNT(*) FILTER (WHERE vd.position = 'abstention')                                    AS total_abstentions,
        COUNT(*) FILTER (WHERE vd.position = 'non_votant')                                    AS total_non_votants,
        -- [/etape:votes-par-position]
        COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                            AND vd.position != gp.position_reference)                         AS total_rebel,

        ROUND(
            -- [etape:fidelite]
            COUNT(*) FILTER (WHERE vd.position = gp.position_reference)
                * 100.0 / NULLIF(
                    COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                                        AND gp.position_reference IS NOT NULL), 0
                ), 1
        )                                                                                      AS taux_fidelite
            -- [/etape:fidelite]
    -- [etape:regroupement]
    FROM votes_deputes vd
             JOIN scrutins s
                  ON s.uid = vd.scrutin_uid
             -- [etape:position-du-groupe]
             LEFT JOIN mv_scrutins_groupes_positions gp
                       ON gp.scrutin_uid = vd.scrutin_uid
                           AND gp.groupe_id = vd.groupe_id
             -- [/etape:position-du-groupe]
    GROUP BY
        vd.depute_id,
        s.legislature_snapshot
    -- [/etape:regroupement]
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
     -- Scrutins attendus : pendant le mandat, hors fonctions au Gouvernement
     -- commencées pendant ce mandat, hors censure. Un scrutin compté une fois
     -- même si deux périodes de mandat se recouvrent.
     scrutins_attendus AS (
         SELECT DISTINCT md.acteur_uid, md.legislature, s.uid AS scrutin_uid
         FROM mandats_depute md
                  JOIN scrutins s
                       ON s.legislature_snapshot = md.legislature
                           AND s.date_scrutin BETWEEN md.debut AND md.fin
         WHERE s.type_scrutin_code IS DISTINCT FROM 'MOC'
           AND NOT EXISTS (SELECT 1
                           FROM mandats g
                           WHERE g.acteur_uid = md.acteur_uid
                             AND g.type_organe = 'GOUVERNEMENT'
                             AND g.date_debut > md.debut
                             AND g.date_debut <= md.fin
                             AND s.date_scrutin BETWEEN g.date_debut AND COALESCE(g.date_fin, md.fin))
     ),
     participation AS (
         SELECT sa.acteur_uid AS depute_uid,
                sa.legislature,
                COUNT(*)                                                                      AS scrutins_mandat,
                COUNT(*) FILTER (WHERE vd.position = 'non_votant'
                                    AND vd.cause_position IN ('MG', 'PAN', 'PSE'))            AS non_votants_statutaires,
                COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention'))       AS votes_exprimes,
                COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                                    AND vd.par_delegation)                                    AS votes_par_delegation
         FROM scrutins_attendus sa
                  LEFT JOIN votes_deputes vd
                            ON vd.scrutin_uid = sa.scrutin_uid
                                AND vd.depute_id = sa.acteur_uid
         GROUP BY sa.acteur_uid, sa.legislature
     )
SELECT
    COALESCE(v.depute_uid, p.depute_uid)                                                      AS depute_uid,
    COALESCE(v.legislature, p.legislature)                                                    AS legislature,
    COALESCE(v.total_votes, 0)                                                                AS total_votes,
    COALESCE(v.total_pour, 0)                                                                 AS total_pour,
    COALESCE(v.total_contre, 0)                                                               AS total_contre,
    COALESCE(v.total_abstentions, 0)                                                          AS total_abstentions,
    COALESCE(v.total_non_votants, 0)                                                          AS total_non_votants,
    COALESCE(v.total_rebel, 0)                                                                AS total_rebel,
    v.taux_fidelite,
    ROUND(COALESCE(p.votes_exprimes, 0) * 100.0
              / NULLIF(COALESCE(p.scrutins_mandat, 0) - COALESCE(p.non_votants_statutaires, 0), 0), 1) AS taux_participation,
    COALESCE(p.scrutins_mandat, 0)::int                                                       AS scrutins_mandat,
    COALESCE(p.non_votants_statutaires, 0)::int                                               AS non_votants_statutaires,
    COALESCE(p.votes_exprimes, 0)::int                                                        AS votes_exprimes,
    COALESCE(p.votes_par_delegation, 0)::int                                                  AS votes_par_delegation
FROM votes v
         FULL JOIN participation p
                   ON p.depute_uid = v.depute_uid
                       AND p.legislature = v.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_stats_votes_uq ON agg_deputes_stats_votes (depute_uid, legislature);
