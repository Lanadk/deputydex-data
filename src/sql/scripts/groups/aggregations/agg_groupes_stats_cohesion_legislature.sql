-- OK VALIDE (2026-12-11, fixtures cohesion.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_cohesion_legislature
-- ============================================================
-- Cohésion des groupes parlementaires, par législature
--
-- Question : quand les membres d'un groupe votent, à quel point votent-ils
-- dans le même sens ?
--
-- Logique :
--   - Pour chaque (scrutin, groupe), on part des décomptes du groupe
--     (scrutins_groupes_agregats, délégations comprises) :
--     Y = pour, N = contre, A = abstentions, T = Y + N + A.
--     La position majoritaire est RECALCULÉE (max(Y, N, A)). Le champ
--     publié scrutins_groupes.position_majoritaire n'est pas lu : il
--     contredit les décomptes sur environ 3 % des lignes en L17.
--   - Deux mesures par scrutin, liées par AI = 1,5 × part - 0,5 :
--       * part alignée = max(Y, N, A) / T : part des votants qui ont suivi
--         la position majoritaire du groupe. Va de 1/3 à 1. C'est la
--         mesure mise en avant par le front ;
--       * Agreement Index de Hix, Noury et Roland (2005) :
--         AI = (max(Y, N, A) - 0,5 × (T - max(Y, N, A))) / T. Va de 0
--         (groupe partagé en trois tiers égaux) à 1 (unanimité).
--         Indicateur de référence des études parlementaires.
--   - Taux du groupe = moyenne NON pondérée des scrutins (chaque scrutin
--     compte pour une observation, quel que soit son nombre de votants).
--     La relation AI = 1,5 × part - 0,5 reste donc vraie sur les moyennes.
--   - Seuls les scrutins où au moins 5 membres du groupe ont voté (pour,
--     contre ou abstention) sont pris en compte.
--   - Scrutins publics de l'Assemblée seulement (SPO, SPS). Exclus :
--       * motions de censure (MOC) : seuls les « pour » y sont recensés
--         (art. 49, al. 2 de la Constitution), tous les groupes y
--         paraissaient unanimes ;
--       * Congrès (SSG) : les groupes du Sénat y votent aussi.
--
-- Colonnes :
--   - groupe_id              : identifiant technique du groupe
--   - legislature            : législature
--   - code                   : code court du groupe
--   - libelle                : nom du groupe
--   - nb_scrutins_couverts   : scrutins pris en compte
--   - nb_votes_eligibles     : somme des votants (pour + contre + abstention)
--   - nb_votes_alignes       : somme des votes alignés sur la position majoritaire
--   - taux_alignement        : part alignée moyenne, entre 1/3 et 1
--   - taux_cohesion          : Agreement Index moyen, entre 0 et 1
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_cohesion_legislature AS
WITH cohesion_par_scrutin AS (
    SELECT
        sga.groupe_id,
        sga.groupe_legislature AS legislature,
        sga.scrutin_uid,
        COALESCE(sga.pour, 0) AS pour,
        COALESCE(sga.contre, 0) AS contre,
        COALESCE(sga.abstentions, 0) AS abstentions,
        COALESCE(sga.pour, 0) + COALESCE(sga.contre, 0) + COALESCE(sga.abstentions, 0) AS total_votants
    FROM scrutins_groupes_agregats sga
             INNER JOIN scrutins s
                        ON s.uid = sga.scrutin_uid
    WHERE s.type_scrutin_code IN ('SPO', 'SPS')
      AND (
              COALESCE(sga.pour, 0)
                  + COALESCE(sga.contre, 0)
                  + COALESCE(sga.abstentions, 0)
          ) >= 5
),
     cohesion_par_scrutin_calculee AS (
         SELECT
             cps.groupe_id,
             cps.legislature,
             cps.scrutin_uid,
             cps.total_votants,
             GREATEST(cps.pour, cps.contre, cps.abstentions) AS max_position,
             GREATEST(cps.pour, cps.contre, cps.abstentions)::numeric
                 / cps.total_votants AS part_alignee_scrutin,
             (
                 GREATEST(cps.pour, cps.contre, cps.abstentions)::numeric
                     - 0.5 * (cps.total_votants - GREATEST(cps.pour, cps.contre, cps.abstentions))
             ) / cps.total_votants AS taux_cohesion_scrutin
         FROM cohesion_par_scrutin cps
     )
SELECT
    c.groupe_id,
    c.legislature,
    rg.code,
    rg.libelle,
    COUNT(DISTINCT c.scrutin_uid) AS nb_scrutins_couverts,
    SUM(c.total_votants) AS nb_votes_eligibles,
    SUM(c.max_position) AS nb_votes_alignes,
    ROUND(AVG(c.part_alignee_scrutin), 4) AS taux_alignement,
    ROUND(AVG(c.taux_cohesion_scrutin), 4) AS taux_cohesion
FROM cohesion_par_scrutin_calculee c
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = c.groupe_id
                       AND rg.groupe_legislature = c.legislature
GROUP BY
    c.groupe_id,
    c.legislature,
    rg.code,
    rg.libelle;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_cohesion_legislature_uq ON agg_groupes_stats_cohesion_legislature (groupe_id, legislature);
