-- OK VALIDE (2026-12-09, fixtures couverture-positions.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)

-- ============================================================
-- VIEW : agg_groupes_stats_couverture_scrutins
-- ============================================================
-- Nombre de scrutins tenus pendant la vie de chaque groupe
--
-- Question : « combien de scrutins le groupe a-t-il connus ? »
-- Le front l'affiche sur la page d'un groupe (« scrutins de la
-- législature »).
--
-- Logique :
--   - Scrutins publics de l'Assemblée seulement (SPO, SPS) :
--     motions de censure (MOC) et Congrès (SSG) exclus, comme pour
--     les autres statistiques de vote.
--   - Un scrutin est « couvert » si sa date tombe entre la création
--     et la dissolution du groupe (organes.date_debut / date_fin,
--     bornes incluses), que ses membres aient voté ou non.
--   - On ne lit pas scrutins_groupes : un groupe y est listé même
--     sans aucun vote, et 12 scrutins de L17 (n° 489 à 501) y
--     publient tous les groupes sous PO0.
--   - Seuls les groupes de l'Assemblée (organes.code_type = 'GP') ont
--     des scrutins couverts : les groupes du Sénat, présents dans
--     ref_groupes à cause du Congrès, et le groupe sans dates PO0 ont 0.
--
-- Colonnes :
--   - groupe_id                  : identifiant technique du groupe
--   - legislature                : législature du groupe
--   - code                       : code court du groupe
--   - libelle                    : nom du groupe
--   - nb_scrutins_couverts       : scrutins SPO/SPS pendant la vie du groupe
--   - nb_scrutins_legislature    : scrutins SPO/SPS de la législature
--   - taux_couverture_scrutins   : nb_scrutins_couverts / nb_scrutins_legislature, en %
--
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_couverture_scrutins AS
WITH scrutins_retenus AS (SELECT s.uid,
                                 s.legislature_snapshot AS legislature,
                                 s.date_scrutin::date   AS jour
                          FROM scrutins s
                          WHERE s.type_scrutin_code IN ('SPO', 'SPS')),
     scrutins_legislature AS (SELECT legislature,
                                     COUNT(*) AS nb_scrutins_legislature
                              FROM scrutins_retenus
                              GROUP BY legislature)
SELECT rg.groupe_id,
       rg.groupe_legislature                    AS legislature,
       rg.code,
       rg.libelle,

       COUNT(sr.uid)                            AS nb_scrutins_couverts,

       COALESCE(sl.nb_scrutins_legislature, 0) AS nb_scrutins_legislature,

       ROUND(
               COUNT(sr.uid)::numeric * 100
                   / NULLIF(sl.nb_scrutins_legislature, 0),
               2
       )                                        AS taux_couverture_scrutins

FROM ref_groupes rg

         LEFT JOIN organes o
                   ON o.uid = rg.groupe_id
                       AND o.code_type = 'GP'

         LEFT JOIN scrutins_retenus sr
                   ON sr.legislature = rg.groupe_legislature
                       AND sr.jour >= o.date_debut
                       AND (o.date_fin IS NULL OR sr.jour <= o.date_fin)

         LEFT JOIN scrutins_legislature sl
                   ON sl.legislature = rg.groupe_legislature

GROUP BY rg.groupe_id,
         rg.groupe_legislature,
         rg.code,
         rg.libelle,
         sl.nb_scrutins_legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_couverture_scrutins_uq ON agg_groupes_stats_couverture_scrutins (groupe_id, legislature);
