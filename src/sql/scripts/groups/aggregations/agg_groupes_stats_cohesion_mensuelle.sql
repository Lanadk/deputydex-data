-- OK VALIDE (2026-12-11, fixtures cohesion.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_cohesion_mensuelle
-- ============================================================
-- Cohésion des groupes parlementaires, par mois
--
-- Même calcul que agg_groupes_stats_cohesion_legislature (voir ce
-- fichier pour le détail), découpé par mois du scrutin :
--   - part alignée = max(Y, N, A) / T, mise en avant par le front ;
--   - Agreement Index de Hix, Noury et Roland =
--     (max(Y, N, A) - 0,5 × (T - max(Y, N, A))) / T ;
--   - moyennes NON pondérées des scrutins du mois ;
--   - scrutins où au moins 5 membres du groupe ont voté ;
--   - scrutins publics de l'Assemblée seulement (SPO, SPS) : motions de
--     censure et Congrès exclus.
--
-- Lecture : un mois avec très peu de scrutins (ex. un seul scrutin en
-- rentrée) peut afficher un score éloigné des mois voisins. Ce n'est pas
-- du bruit à filtrer : un scrutin serré isolé est un vrai événement. Pas
-- de plancher de nb_scrutins_mois, volontairement.
--
-- Colonnes :
--   - groupe_id            : identifiant technique du groupe
--   - legislature          : législature
--   - code                 : code court du groupe
--   - libelle              : nom du groupe
--   - mois                 : premier jour du mois
--   - nb_scrutins_mois     : scrutins du mois pris en compte
--   - nb_votes_eligibles   : somme des votants (pour + contre + abstention)
--   - nb_votes_alignes     : somme des votes alignés sur la position majoritaire
--   - taux_alignement      : part alignée moyenne, entre 1/3 et 1
--   - taux_cohesion        : Agreement Index moyen, entre 0 et 1
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_cohesion_mensuelle AS
WITH cohesion_par_scrutin AS (
    SELECT
        sga.groupe_id,
        sga.groupe_legislature AS legislature,
        sga.scrutin_uid,
        date_trunc('month', s.date_scrutin)::date AS mois,
        COALESCE(sga.pour, 0) AS pour,
        COALESCE(sga.contre, 0) AS contre,
        COALESCE(sga.abstentions, 0) AS abstentions,
        COALESCE(sga.pour, 0) + COALESCE(sga.contre, 0) + COALESCE(sga.abstentions, 0) AS total_votants
    FROM scrutins_groupes_agregats sga
             INNER JOIN scrutins s
                        ON s.uid = sga.scrutin_uid
    -- [etape:scrutins-retenus]
    WHERE s.date_scrutin IS NOT NULL
      AND s.type_scrutin_code IN ('SPO', 'SPS')
      AND (
              COALESCE(sga.pour, 0)
                  + COALESCE(sga.contre, 0)
                  + COALESCE(sga.abstentions, 0)
          ) >= 5
    -- [/etape:scrutins-retenus]
),
     cohesion_par_scrutin_calculee AS (
         SELECT
             cps.groupe_id,
             cps.legislature,
             cps.scrutin_uid,
             cps.mois,
             cps.total_votants,
             -- [etape:part-alignee]
             GREATEST(cps.pour, cps.contre, cps.abstentions) AS max_position,
             GREATEST(cps.pour, cps.contre, cps.abstentions)::numeric
                 / cps.total_votants AS part_alignee_scrutin,
             -- [/etape:part-alignee]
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
    c.mois,
    -- [etape:moyenne-mensuelle]
    COUNT(DISTINCT c.scrutin_uid) AS nb_scrutins_mois,
    SUM(c.total_votants) AS nb_votes_eligibles,
    SUM(c.max_position) AS nb_votes_alignes,
    ROUND(AVG(c.part_alignee_scrutin), 4) AS taux_alignement,
    ROUND(AVG(c.taux_cohesion_scrutin), 4) AS taux_cohesion
    -- [/etape:moyenne-mensuelle]
FROM cohesion_par_scrutin_calculee c
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = c.groupe_id
                       AND rg.groupe_legislature = c.legislature
GROUP BY
    c.groupe_id,
    c.legislature,
    rg.code,
    rg.libelle,
    c.mois;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_cohesion_mensuelle_uq ON agg_groupes_stats_cohesion_mensuelle (groupe_id, legislature, mois);
