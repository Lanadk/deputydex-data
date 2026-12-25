-- ============================================================
-- VIEW : agg_methodologie_mesures
-- ============================================================
-- Les chiffres cités dans les textes des pages Méthodologie du site, pour
-- qu'ils suivent les données à chaque rafraîchissement. Une ligne par
-- législature.
--
-- Colonnes :
--   - donnees_au                    : date du dernier scrutin de la législature
--   - effectif_moyen, taux_presence, taux_participation_scrutins : agg_assemblee_presence
--   - votes_exprimes                : votes pour / contre / abstention, délégations comprises
--   - votes_par_delegation          : ceux émis par un collègue
--   - jours_seance_sans_scrutin     : jours de séance sans aucun scrutin public
--   - orateurs_moyens_sans_scrutin  : orateurs visibles en moyenne ces jours-là
--   - presence_mediane, _min, _max  : taux des députés ayant au moins 50 jours attendus
--   - jours_annonces_non_tenus      : séances « Confirmé » passées à l'agenda, sans compte rendu ni scrutin
--   - positions_publiees            : couples (groupe × scrutin) avec une position publiée
--   - positions_contredites         : ceux où une autre position a réuni plus de voix
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_methodologie_mesures AS
WITH dernier_scrutin AS (
    SELECT legislature_snapshot AS legislature, MAX(date_scrutin::date) AS donnees_au
    FROM scrutins
    GROUP BY legislature_snapshot
),
votes AS (
    SELECT s.legislature_snapshot AS legislature,
           COUNT(*)                                          AS votes_exprimes,
           COUNT(*) FILTER (WHERE vd.par_delegation)         AS votes_par_delegation
    FROM votes_deputes vd
             JOIN scrutins s ON s.uid = vd.scrutin_uid
    WHERE vd.position IN ('pour', 'contre', 'abstention')
    GROUP BY s.legislature_snapshot
),
sans_scrutin AS (
    SELECT d.legislature, d.jour, COUNT(DISTINCT p.acteur_uid) AS orateurs
    FROM mv_debats_seances_jours d
             LEFT JOIN mv_scrutins_jours s ON s.legislature = d.legislature AND s.jour = d.jour
             LEFT JOIN mv_debats_presence_jour p ON p.legislature = d.legislature AND p.jour = d.jour
    WHERE s.jour IS NULL
    GROUP BY d.legislature, d.jour
),
silence AS (
    SELECT legislature,
           COUNT(*)::int                      AS jours_seance_sans_scrutin,
           ROUND(AVG(orateurs), 1)            AS orateurs_moyens_sans_scrutin
    FROM sans_scrutin
    GROUP BY legislature
),
deputes AS (
    SELECT legislature,
           ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY taux_presence)::numeric, 1) AS presence_mediane,
           MIN(taux_presence)                                                           AS presence_min,
           MAX(taux_presence)                                                           AS presence_max
    FROM agg_deputes_presence
    WHERE legislature IS NOT NULL
      AND jours_attendus >= 50
    GROUP BY legislature
),
agenda AS (
    SELECT DISTINCT r.legislature_snapshot AS legislature,
                    (r.date_debut AT TIME ZONE 'Europe/Paris')::date AS jour
    FROM reunions r
             JOIN organes o ON o.uid = r.organe_uid
    WHERE r.etat = 'Confirmé'
      AND o.code_type = 'ASSEMBLEE'
      AND r.date_debut <= now()
),
non_tenus AS (
    SELECT a.legislature, COUNT(*)::int AS jours_annonces_non_tenus
    FROM agenda a
    WHERE NOT EXISTS (SELECT 1 FROM mv_debats_seances_jours d WHERE d.jour = a.jour)
      AND NOT EXISTS (SELECT 1 FROM mv_scrutins_jours s WHERE s.jour = a.jour)
    GROUP BY a.legislature
),
positions AS (
    SELECT s.legislature_snapshot AS legislature,
           COUNT(*)::int AS positions_publiees,
           COUNT(*) FILTER (
               WHERE (CASE sg.position_majoritaire
                          WHEN 'pour' THEN a.pour
                          WHEN 'contre' THEN a.contre
                          ELSE a.abstentions
                      END) < GREATEST(a.pour, a.contre, a.abstentions)
           )::int AS positions_contredites
    FROM scrutins_groupes sg
             JOIN scrutins_groupes_agregats a ON a.scrutin_uid = sg.scrutin_uid AND a.groupe_id = sg.groupe_id
             JOIN scrutins s ON s.uid = sg.scrutin_uid
    WHERE sg.position_majoritaire IS NOT NULL
    GROUP BY s.legislature_snapshot
)
SELECT p.legislature,
       ds.donnees_au,
       p.effectif_moyen,
       p.taux_presence,
       p.taux_participation_scrutins,
       v.votes_exprimes,
       v.votes_par_delegation,
       COALESCE(si.jours_seance_sans_scrutin, 0) AS jours_seance_sans_scrutin,
       si.orateurs_moyens_sans_scrutin,
       d.presence_mediane,
       d.presence_min,
       d.presence_max,
       COALESCE(n.jours_annonces_non_tenus, 0)   AS jours_annonces_non_tenus,
       po.positions_publiees,
       po.positions_contredites
FROM agg_assemblee_presence p
         LEFT JOIN dernier_scrutin ds ON ds.legislature = p.legislature
         LEFT JOIN votes v ON v.legislature = p.legislature
         LEFT JOIN silence si ON si.legislature = p.legislature
         LEFT JOIN deputes d ON d.legislature = p.legislature
         LEFT JOIN non_tenus n ON n.legislature = p.legislature
         LEFT JOIN positions po ON po.legislature = p.legislature
WHERE p.legislature IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS agg_methodologie_mesures_uq ON agg_methodologie_mesures (legislature);
