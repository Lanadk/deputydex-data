-- OK VALIDE (2026-12-08, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_stats_votes_bilan
-- ============================================================
-- Bilan des votes d'un groupe parlementaire sur une législature, en
-- nombres : pour, contre, abstention, non-votant et absent, et le nombre
-- de scrutins auxquels il a participé.
--
-- En d'autres termes :
--   sur les N scrutins tenus pendant que le groupe avait des membres, ses
--   députés ont voté X fois pour, Y fois contre, Z fois abstention, ont
--   été A fois non-votants et B fois absents.
--
-- Logique :
--   - Positions (pour / contre / abstention / non-votant) : lignes de
--     votes_deputes, attribuées au groupe du vote (vd.groupe_id, tel que
--     publié par l'AN), délégations comprises.
--   - Non-votant : dans l'open data, uniquement les non-votants
--     STATUTAIRES (cause_position : MG membre du Gouvernement, PAN
--     présidence de l'Assemblée, PSE présidence de séance) — ils ne
--     pouvaient pas voter, ce ne sont pas des absents.
--   - Absent : l'open data ne liste, par scrutin, que les votants et les
--     non-votants déclarés. Un absent est donc reconstitué : membre du
--     groupe à la date du scrutin (acteurs_groupes), attendu ce jour-là
--     (mandat ASSEMBLEE, hors fonctions au Gouvernement : mêmes règles que
--     agg_groupes_stats_participation_legislature), sans aucune ligne de
--     vote sur ce scrutin. Un député membre de deux groupes le même jour
--     (jour de changement) ne compte que pour le plus récent.
--   - Motions de censure (type_scrutin_code = 'MOC') exclues du bilan :
--     seuls les « pour » sont enregistrés, ne pas la voter n'est pas une
--     absence.
--   - Scrutins : un scrutin (hors censure) compte pour le groupe s'il
--     s'est tenu pendant qu'il avait au moins un membre attendu, ou si
--     l'un de ses membres y a une ligne de vote. « Participé » : au moins
--     un membre a voté pour, contre ou abstention.
--   - Sur la plupart des scrutins (amendements), seule une partie des
--     députés vote : les absents dominent le total, c'est attendu.
--
-- Colonnes :
--   - groupe_id               : identifiant technique du groupe
--   - legislature             : législature du groupe
--   - code                    : code court du groupe
--   - libelle                 : nom du groupe
--   - nb_scrutins             : scrutins hors censure tenus pendant que le groupe existait
--   - nb_scrutins_participes  : dont scrutins où au moins un membre a voté
--                               pour, contre ou abstention
--   - nb_pour                 : votes « pour » de ses membres
--   - nb_contre               : votes « contre »
--   - nb_abstentions          : votes « abstention »
--   - nb_non_votants          : non-votants (statutaires, voir ci-dessus)
--   - nb_absents              : membres absents (reconstitués, voir ci-dessus)
--   - nb_positions            : somme des cinq colonnes précédentes
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_votes_bilan AS
WITH mandats_depute AS (
    SELECT DISTINCT m.acteur_uid,
                    m.legislature,
                    COALESCE(m.mandature_date_prise_fonction, m.date_debut) AS debut,
                    COALESCE(m.date_fin, 'infinity'::date)                  AS fin
    FROM mandats m
    WHERE m.type_organe = 'ASSEMBLEE'
),
     -- Scrutins où le député était attendu : pendant son mandat, hors fonctions
     -- au Gouvernement commencées pendant le mandat, hors censure.
     scrutins_attendus AS (
         SELECT DISTINCT md.acteur_uid, md.legislature, s.uid AS scrutin_uid, s.date_scrutin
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
     -- Membres de chaque groupe attendus à chaque scrutin de sa législature ;
     -- un député en deux groupes le même jour : le plus récent seulement.
     membres_scrutin AS (
         SELECT DISTINCT ON (sa.scrutin_uid, sa.acteur_uid)
                sa.scrutin_uid,
                ag.groupe_id,
                ag.groupe_legislature AS legislature,
                sa.acteur_uid
         FROM scrutins_attendus sa
                  JOIN acteurs_groupes ag
                       ON ag.acteur_uid = sa.acteur_uid
                           AND ag.groupe_legislature = sa.legislature
                           AND ag.date_debut <= sa.date_scrutin
                           AND (ag.date_fin IS NULL OR ag.date_fin >= sa.date_scrutin)
         ORDER BY sa.scrutin_uid, sa.acteur_uid, ag.date_debut DESC, ag.groupe_id
     ),
     -- Lignes de vote hors censure.
     votes_hors_censure AS (
         SELECT vd.*
         FROM votes_deputes vd
                  JOIN scrutins s ON s.uid = vd.scrutin_uid
         WHERE vd.groupe_id IS NOT NULL
           AND s.type_scrutin_code IS DISTINCT FROM 'MOC'
     ),
     absents AS (
         SELECT ms.groupe_id,
                ms.legislature,
                COUNT(*) AS nb_absents
         FROM membres_scrutin ms
         WHERE NOT EXISTS (SELECT 1
                           FROM votes_deputes vd
                           WHERE vd.scrutin_uid = ms.scrutin_uid
                             AND vd.depute_id = ms.acteur_uid)
         GROUP BY ms.groupe_id, ms.legislature
     ),
     positions AS (
         SELECT vd.groupe_id,
                vd.groupe_legislature                                                   AS legislature,
                COUNT(DISTINCT vd.scrutin_uid)
                FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention'))          AS nb_scrutins_participes,
                COUNT(*) FILTER (WHERE vd.position = 'pour')                            AS nb_pour,
                COUNT(*) FILTER (WHERE vd.position = 'contre')                          AS nb_contre,
                COUNT(*) FILTER (WHERE vd.position = 'abstention')                      AS nb_abstentions,
                COUNT(*) FILTER (WHERE vd.position = 'non_votant')                      AS nb_non_votants
         FROM votes_hors_censure vd
         GROUP BY vd.groupe_id, vd.groupe_legislature
     ),
     scrutins_groupe AS (
         SELECT groupe_id, legislature, COUNT(DISTINCT scrutin_uid) AS nb_scrutins
         FROM (SELECT ms.groupe_id, ms.legislature, ms.scrutin_uid
               FROM membres_scrutin ms
               UNION
               SELECT vd.groupe_id, vd.groupe_legislature, vd.scrutin_uid
               FROM votes_hors_censure vd) u
         GROUP BY groupe_id, legislature
     )
SELECT sg.groupe_id,
       sg.legislature,
       rg.code,
       rg.libelle,
       sg.nb_scrutins::int                                  AS nb_scrutins,
       COALESCE(p.nb_scrutins_participes, 0)::int           AS nb_scrutins_participes,
       COALESCE(p.nb_pour, 0)::int                          AS nb_pour,
       COALESCE(p.nb_contre, 0)::int                        AS nb_contre,
       COALESCE(p.nb_abstentions, 0)::int                   AS nb_abstentions,
       COALESCE(p.nb_non_votants, 0)::int                   AS nb_non_votants,
       COALESCE(a.nb_absents, 0)::int                       AS nb_absents,
       (COALESCE(p.nb_pour, 0) + COALESCE(p.nb_contre, 0) + COALESCE(p.nb_abstentions, 0)
           + COALESCE(p.nb_non_votants, 0) + COALESCE(a.nb_absents, 0))::int AS nb_positions
FROM scrutins_groupe sg
         LEFT JOIN positions p
                   ON p.groupe_id = sg.groupe_id
                       AND p.legislature = sg.legislature
         LEFT JOIN absents a
                   ON a.groupe_id = sg.groupe_id
                       AND a.legislature = sg.legislature
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = sg.groupe_id
                       AND rg.groupe_legislature = sg.legislature;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_votes_bilan_uq ON agg_groupes_stats_votes_bilan (groupe_id, legislature);
