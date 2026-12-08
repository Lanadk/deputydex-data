-- OK VALIDE (2026-12-08, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_participation_mensuelle
-- ============================================================
-- Participation mensuelle moyenne des députés par groupe
--
-- Moyenne des députés par mois
-- Logique :
--   - Pour chaque scrutin, on reconstitue les membres du groupe qui
--     pouvaient y voter (mêmes règles que
--     agg_groupes_stats_participation_legislature : mandat ASSEMBLEE
--     hors fonctions au Gouvernement, hors motion de censure, hors
--     non-vote statutaire MG / PAN / PSE, groupe à la date du scrutin,
--     le plus récent un jour de changement)
--   - Pour chaque député, on vérifie s'il a participé au scrutin
--     (pour / contre / abstention, délégations comprises, quel que soit
--     le groupe sous lequel le vote est publié)
--   - On calcule ensuite, par mois, le taux de participation de chaque député
--   - Enfin, on calcule la moyenne de ces taux au niveau du groupe
--
-- taux_participation_depute(d, m) =
--     nb_scrutins_participes(d, m)
--     /
--     nb_scrutins_eligibles(d, m)
-- taux_participation_groupe(m) = (1 / N) × Σ [ nb_participes(d) / nb_eligibles(d) ]
-- N = nombre de députés du groupe ayant au moins un scrutin éligible ce mois
--
-- Moyenne simple des taux individuels (et non ratio pondéré comme la vue
-- législature) : un député arrivé en fin de mois pèse autant qu'un autre.
--
-- Colonnes :
--   - groupe_id                         : identifiant technique du groupe
--   - legislature                       : législature
--   - code                              : code court du groupe
--   - libelle                           : nom du groupe
--   - mois                              : mois d'observation
--   - nb_deputes_concernes              : nombre de députés concernés ce mois
--   - nb_scrutins_mois                  : scrutins du mois éligibles pour au moins
--                                         un membre du groupe (hors censure)
--   - taux_participation_moyen_deputes  : moyenne mensuelle des taux individuels
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_participation_mensuelle AS
WITH mandats_depute AS (SELECT DISTINCT m.acteur_uid,
                                        m.legislature,
                                        COALESCE(m.mandature_date_prise_fonction, m.date_debut) AS debut,
                                        COALESCE(m.date_fin, 'infinity'::date)                  AS fin
                        FROM mandats m
                        WHERE m.type_organe = 'ASSEMBLEE'),
     scrutins_attendus AS (SELECT DISTINCT md.acteur_uid,
                                           md.legislature,
                                           s.uid AS scrutin_uid,
                                           s.date_scrutin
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
                                               AND s.date_scrutin BETWEEN g.date_debut AND COALESCE(g.date_fin, md.fin))),
     groupe_membres_scrutins AS (SELECT DISTINCT ON (sa.scrutin_uid, sa.acteur_uid)
                                        sa.scrutin_uid,
                                        date_trunc('month', sa.date_scrutin)::date AS mois,
                                        ag.groupe_id,
                                        ag.groupe_legislature,
                                        sa.acteur_uid                              AS depute_id
                                 FROM scrutins_attendus sa
                                          JOIN acteurs_groupes ag
                                               ON ag.acteur_uid = sa.acteur_uid
                                                   AND ag.groupe_legislature = sa.legislature
                                                   AND ag.date_debut <= sa.date_scrutin
                                                   AND (ag.date_fin IS NULL OR ag.date_fin >= sa.date_scrutin)
                                 ORDER BY sa.scrutin_uid, sa.acteur_uid, ag.date_debut DESC, ag.groupe_id),
     eligibles AS (SELECT gms.groupe_id,
                          gms.groupe_legislature                                 AS legislature,
                          gms.mois,
                          gms.depute_id,
                          gms.scrutin_uid,
                          (vd.position IN ('pour', 'contre', 'abstention'))      AS participe
                   FROM groupe_membres_scrutins gms
                            LEFT JOIN votes_deputes vd
                                      ON vd.scrutin_uid = gms.scrutin_uid
                                          AND vd.depute_id = gms.depute_id
                   WHERE NOT COALESCE(vd.position = 'non_votant'
                                          AND vd.cause_position IN ('MG', 'PAN', 'PSE'), FALSE)),
     participations_individuelles AS (SELECT groupe_id,
                                             legislature,
                                             mois,
                                             depute_id,
                                             COUNT(*)                         AS nb_scrutins_eligibles,
                                             COUNT(*) FILTER (WHERE participe) AS nb_scrutins_participes
                                      FROM eligibles
                                      GROUP BY groupe_id, legislature, mois, depute_id),
     participations_groupes_mensuelles AS (SELECT pi.groupe_id,
                                                  pi.legislature,
                                                  pi.mois,
                                                  COUNT(*) AS nb_deputes_concernes,
                                                  ROUND(
                                                          AVG(
                                                                  pi.nb_scrutins_participes::numeric
                                                                      / NULLIF(pi.nb_scrutins_eligibles, 0)
                                                          ) * 100,
                                                          2
                                                  )        AS taux_participation_moyen_deputes
                                           FROM participations_individuelles pi
                                           GROUP BY pi.groupe_id,
                                                    pi.legislature,
                                                    pi.mois),
     scrutins_groupes_mensuels AS (SELECT groupe_id,
                                          legislature,
                                          mois,
                                          COUNT(DISTINCT scrutin_uid) AS nb_scrutins_mois
                                   FROM eligibles
                                   GROUP BY groupe_id, legislature, mois)
SELECT pgm.groupe_id,
       pgm.legislature,
       rg.code,
       rg.libelle,
       pgm.mois,
       pgm.nb_deputes_concernes,
       COALESCE(sgm.nb_scrutins_mois, 0) AS nb_scrutins_mois,
       pgm.taux_participation_moyen_deputes
FROM participations_groupes_mensuelles pgm
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = pgm.groupe_id
                       AND rg.groupe_legislature = pgm.legislature
         LEFT JOIN scrutins_groupes_mensuels sgm
                   ON sgm.groupe_id = pgm.groupe_id
                       AND sgm.legislature = pgm.legislature
                       AND sgm.mois = pgm.mois;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_participation_mensuelle_uq ON agg_groupes_stats_participation_mensuelle (groupe_id, legislature, mois);
