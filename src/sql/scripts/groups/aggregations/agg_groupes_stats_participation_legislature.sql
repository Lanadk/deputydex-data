-- OK VALIDE (2026-12-08, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_participation_legislature
-- ============================================================
-- Synthèse de la participation des députés par groupe
-- à l’échelle de la législature
--
-- Ratio pondéré global
-- Logique :
--   - Reconstitue, pour chaque député, les scrutins auxquels il
--     pouvait participer pendant qu’il appartenait au groupe (règles
--     ci-dessous, les mêmes que agg_deputes_stats_votes)
--   - Calcule le nombre de scrutins éligibles et le nombre de
--     scrutins effectivement participés (pour / contre / abstention,
--     délégations comprises)
--   - Agrège ensuite au niveau groupe / législature
--   - Le taux final correspond à une moyenne pondérée par le nombre
--     réel de scrutins éligibles, et non à une moyenne simple des députés
--
-- Scrutin éligible pour un député :
--   - tenu pendant son mandat ASSEMBLEE (prise de fonction → fin), hors
--     fonctions au Gouvernement commencées pendant le mandat (de la
--     nomination à la fin des fonctions) ;
--   - hors motion de censure (type_scrutin_code = 'MOC') : seuls les
--     « pour » sont enregistrés, ne pas la voter n'est pas une absence ;
--   - hors non-vote statutaire (cause_position MG, PAN, PSE : membre du
--     Gouvernement, présidence de l'Assemblée ou de la séance) ;
--   - attribué au groupe dont il est membre à la date du scrutin
--     (acteurs_groupes) ; un député membre de deux groupes le même jour
--     (jour de changement) ne compte que pour le plus récent.
-- Participé : une position pour / contre / abstention sur ce scrutin,
-- quel que soit le groupe sous lequel l'AN a publié le vote.
--
-- Colonnes :
--   - groupe_id                      : identifiant technique du groupe
--   - legislature                    : législature
--   - code                           : code court du groupe
--   - libelle                        : nom du groupe
--   - nb_deputes_concernes           : nombre de députés concernés
--   - nb_scrutins_eligibles_total    : nombre total de scrutins éligibles cumulés
--   - nb_scrutins_participes_total   : nombre total de scrutins participés cumulés
--   - taux_participation_legislature : taux de participation global du groupe
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_participation_legislature AS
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
                                        ag.groupe_id,
                                        ag.groupe_legislature,
                                        sa.acteur_uid AS depute_id
                                 FROM scrutins_attendus sa
                                          JOIN acteurs_groupes ag
                                               ON ag.acteur_uid = sa.acteur_uid
                                                   AND ag.groupe_legislature = sa.legislature
                                                   AND ag.date_debut <= sa.date_scrutin
                                                   AND (ag.date_fin IS NULL OR ag.date_fin >= sa.date_scrutin)
                                 ORDER BY sa.scrutin_uid, sa.acteur_uid, ag.date_debut DESC, ag.groupe_id),
     participations_individuelles AS (SELECT gms.groupe_id,
                                             gms.groupe_legislature AS legislature,
                                             gms.depute_id,
                                             COUNT(*)               AS nb_scrutins_eligibles,
                                             COUNT(*) FILTER (
                                                 WHERE vd.position IN ('pour', 'contre', 'abstention')
                                                 )                  AS nb_scrutins_participes
                                      FROM groupe_membres_scrutins gms
                                               LEFT JOIN votes_deputes vd
                                                         ON vd.scrutin_uid = gms.scrutin_uid
                                                             AND vd.depute_id = gms.depute_id
                                      WHERE NOT COALESCE(vd.position = 'non_votant'
                                                             AND vd.cause_position IN ('MG', 'PAN', 'PSE'), FALSE)
                                      GROUP BY gms.groupe_id,
                                               gms.groupe_legislature,
                                               gms.depute_id)
SELECT pi.groupe_id,
       pi.legislature,
       rg.code,
       rg.libelle,
       COUNT(*)                       AS nb_deputes_concernes,
       SUM(pi.nb_scrutins_eligibles)  AS nb_scrutins_eligibles_total,
       SUM(pi.nb_scrutins_participes) AS nb_scrutins_participes_total,
       ROUND(
               SUM(pi.nb_scrutins_participes)::numeric
                   / NULLIF(SUM(pi.nb_scrutins_eligibles), 0) * 100,
               2
       )                              AS taux_participation_legislature
FROM participations_individuelles pi
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = pi.groupe_id
                       AND rg.groupe_legislature = pi.legislature
GROUP BY pi.groupe_id,
         pi.legislature,
         rg.code,
         rg.libelle;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_participation_legislature_uq ON agg_groupes_stats_participation_legislature (groupe_id, legislature);
