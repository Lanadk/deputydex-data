-- OK VALIDE (2026-12-08, fixtures expression.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_expression_votes
-- ============================================================
-- Expression des votes d'un groupe parlementaire, par législature
--
-- Question : quand les membres d'un groupe votent, à quelle fréquence
-- tranchent-ils (pour ou contre) plutôt que de s'abstenir ?
--
-- Définition (sens officiel de l'Assemblée) :
--   - Suffrages exprimés : votes pour + votes contre. L'abstention est
--     un vote, mais pas un suffrage exprimé (elle n'entre pas dans le
--     calcul de la majorité).
--   - taux_expression_votes = suffrages exprimés / votes
--                           = (pour + contre) / (pour + contre + abstentions)
--
-- Règles :
--   - Décomptes par groupe de l'open data (scrutins_groupes_agregats),
--     délégations comprises.
--   - Non-votants exclus : ils ne sont pas des absents (les absents ne
--     figurent dans aucun scrutin) mais des députés empêchés de voter
--     par leur fonction : président de l'Assemblée (PAN), président de
--     séance (PSE), membres du gouvernement (MG).
--   - non_votants_volontaires non lu : au niveau des groupes, l'open
--     data y recopie les abstentions (égalité sur 100 % des lignes en
--     L16 et L17 ; le décompte global du scrutin y met 0).
--   - Scrutins publics de l'Assemblée seulement (SPO, SPS) :
--       * motions de censure (MOC) exclues : seuls les « pour » y sont
--         recensés, tous les groupes y paraîtraient à 100 % ;
--       * Congrès (SSG) exclu : les groupes du Sénat y votent aussi.
--   - La présence aux votes (voter ou non) est mesurée ailleurs : vues
--     agg_groupes_stats_participation_*.
--
-- Colonnes :
--   - groupe_id, legislature, code, libelle
--   - nb_scrutins            : scrutins où au moins un membre a voté
--   - nb_votes               : pour + contre + abstentions
--   - nb_suffrages_exprimes  : pour + contre
--   - nb_abstentions         : abstentions
--   - taux_expression_votes  : % (2 décimales) = suffrages exprimés / votes
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_expression_votes AS
WITH decomptes AS (
    SELECT
        sga.scrutin_uid,
        sga.groupe_id,
        sga.groupe_legislature                                     AS legislature,
        COALESCE(sga.pour, 0) + COALESCE(sga.contre, 0)            AS exprimes,
        COALESCE(sga.abstentions, 0)                               AS abstentions
    FROM scrutins_groupes_agregats sga
             INNER JOIN scrutins s
                        ON s.uid = sga.scrutin_uid
    WHERE s.type_scrutin_code IN ('SPO', 'SPS')
),
     par_groupe AS (
         SELECT
             d.groupe_id,
             d.legislature,
             COUNT(*) FILTER (WHERE d.exprimes + d.abstentions > 0) AS nb_scrutins,
             SUM(d.exprimes + d.abstentions)                        AS nb_votes,
             SUM(d.exprimes)                                        AS nb_suffrages_exprimes,
             SUM(d.abstentions)                                     AS nb_abstentions
         FROM decomptes d
         GROUP BY d.groupe_id, d.legislature
     )
SELECT
    pg.groupe_id,
    pg.legislature,
    rg.code,
    rg.libelle,
    pg.nb_scrutins,
    pg.nb_votes,
    pg.nb_suffrages_exprimes,
    pg.nb_abstentions,
    ROUND(pg.nb_suffrages_exprimes::numeric / NULLIF(pg.nb_votes, 0) * 100, 2) AS taux_expression_votes
FROM par_groupe pg
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = pg.groupe_id
                       AND rg.groupe_legislature = pg.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_expression_votes_uq ON agg_groupes_stats_expression_votes (groupe_id, legislature);
