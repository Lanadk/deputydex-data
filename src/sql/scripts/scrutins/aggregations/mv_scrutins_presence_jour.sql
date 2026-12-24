-- OK VALIDE (2026-12-08, fixtures presence.it.spec.ts + invariants sur la base + recoupement site AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : mv_scrutins_presence_jour
-- ============================================================
-- Votes d'un député aux scrutins publics, par jour. Brique « votes »
-- de la présence en hémicycle (voir mv_deputes_presence_jour,
-- domaine presence).
--
-- Logique :
--   - vote personnel = pour / contre / abstention, HORS délégation :
--     un vote par délégation (par_delegation) est émis par un collègue,
--     le député n'est pas en séance (~13 % des votes)
--   - non-votants comptés à part (président de séance, non-votant
--     volontaire…) : pas retenus comme preuve de présence (la
--     présidence de séance est déjà captée par les débats)
--   - votes_deputes ne contient que les députés ayant une position :
--     un député absent n'y a pas de ligne
--   - motions de censure (type_scrutin_code = 'MOC') à part : seuls les
--     « pour » sont enregistrés, elles sortent de la participation
--     (votes_personnels, votes_par_delegation) ; un vote personnel sur
--     une censure reste une preuve de présence (votes_censure)
--
-- Colonnes :
--   - legislature          : législature (legislature_snapshot du scrutin)
--   - acteur_uid           : député
--   - jour                 : date du scrutin
--   - votes_personnels     : votes pour / contre / abstention hors délégation, hors censure
--   - votes_par_delegation : votes pour / contre / abstention par délégation, hors censure
--   - votes_censure        : votes personnels sur une motion de censure
--   - non_votants          : positions « non votant »
--   - non_votants_statutaires : non-votants qui ne pouvaient pas voter (MG membre du
--                            Gouvernement, PAN présidence de l'Assemblée, PSE présidence
--                            de séance), hors censure : retirés du dénominateur de la
--                            participation
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_scrutins_presence_jour AS
SELECT
    -- [etape:tri-des-votes]
    s.legislature_snapshot                                                                       AS legislature,
    vd.depute_id                                                                                 AS acteur_uid,
    s.date_scrutin                                                                               AS jour,
    -- [etape:votes-hors-censure]
    COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                        AND vd.par_delegation IS NOT TRUE
                        AND s.type_scrutin_code IS DISTINCT FROM 'MOC')::int                     AS votes_personnels,
    COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                        AND vd.par_delegation
                        AND s.type_scrutin_code IS DISTINCT FROM 'MOC')::int                     AS votes_par_delegation,
    -- [/etape:votes-hors-censure]
    -- [/etape:tri-des-votes]
    COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention')
                        AND vd.par_delegation IS NOT TRUE
                        AND s.type_scrutin_code = 'MOC')::int                                    AS votes_censure,
    -- [etape:votes-impossibles]
    COUNT(*) FILTER (WHERE vd.position = 'non_votant')::int                                      AS non_votants,
    COUNT(*) FILTER (WHERE vd.position = 'non_votant'
                        AND vd.cause_position IN ('MG', 'PAN', 'PSE')
                        AND s.type_scrutin_code IS DISTINCT FROM 'MOC')::int                     AS non_votants_statutaires
    -- [/etape:votes-impossibles]
FROM votes_deputes vd
         JOIN scrutins s
              ON s.uid = vd.scrutin_uid
WHERE s.date_scrutin IS NOT NULL
GROUP BY 1, 2, 3;

CREATE UNIQUE INDEX IF NOT EXISTS mv_scrutins_presence_jour_uq ON mv_scrutins_presence_jour (legislature, acteur_uid, jour);
CREATE INDEX IF NOT EXISTS mv_scrutins_presence_jour_acteur_jour_idx ON mv_scrutins_presence_jour (acteur_uid, jour);
