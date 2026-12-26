-- ============================================================
-- VIEW : mv_deputes_score_valeurs
-- ============================================================
-- Valeur brute de chaque thème du score d'activité (ref_score_themes),
-- par député et par législature : la base des scores
-- (agg_deputes_score_themes, puis agg_deputes_score et les vues des
-- groupes).
--
-- Population : les députés de agg_deputes_presence (un mandat
-- ASSEMBLEE dans la législature), sauf qui a présidé l'Assemblée
-- pendant la législature (mandat BUREAU de qualité « Président », pas
-- le président d'âge) : il ne vote pas, ne siège pas en commission et
-- dirige les séances, son activité ne se compare pas à celle des autres.
-- Absent de cette vue, il n'a aucun score et ne compte pas dans les
-- classements des autres. Mois de mandat = mois_actifs de
-- cette vue : mois avec au moins un jour attendu ou une séance tenue,
-- hors fonctions au Gouvernement (règles dans mv_deputes_presence_jour).
--
-- Thèmes (valeur ; base, comparée au seuil du thème) :
--   - votes_solennels     : % de votes exprimés (pour, contre, abstention,
--                           délégations comprises) parmi les scrutins publics
--                           solennels (SPS) attendus ; base = scrutins attendus.
--   - scrutins_ordinaires : idem sur les scrutins publics ordinaires (SPO).
--     Scrutins attendus : mêmes règles que la participation de
--     agg_deputes_stats_votes (pendant le mandat, hors fonctions au
--     Gouvernement commencées pendant le mandat), non-votants statutaires
--     (MG, PAN, PSE) retirés. Motions de censure et Congrès hors périmètre.
--   - commission          : % de présences parmi les convocations en
--                           commission (membre de l'organe réuni) ;
--                           base = convocations.
--   - interventions       : prises de parole en séance (hors présidence et
--                           interruptions) par mois de mandat.
--   - questions           : questions posées (écrites, orales sans débat,
--                           au Gouvernement) par mois de mandat.
--   - amendements_deposes : amendements dont il est l'auteur par mois de mandat.
--   - amendements_adoptes : … et adoptés, par mois de mandat.
--   - rapports            : dossiers législatifs dont il est rapporteur (tout
--                           type de rapporteur), par an de mandat.
--   Base des quatre derniers thèmes et des rapports : mois de mandat.
--
-- Groupe : le groupe politique où il a passé le plus de jours de mandat
-- de la législature (le plus récent en cas d'égalité) ; tout député
-- passe par « Non inscrits » avant la formation des groupes.
--
-- Une ligne par (député, thème) ; valeur NULL quand la base est nulle.
--
-- Colonnes :
--   - legislature : législature du mandat
--   - acteur_uid  : député
--   - groupe_uid  : groupe politique principal (NULL si aucun)
--   - theme       : clé du thème (ref_score_themes.theme)
--   - valeur      : valeur brute, dans l'unité du thème
--   - base        : base du thème, comparée au seuil
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_deputes_score_valeurs AS
WITH deputes AS (
    SELECT legislature, acteur_uid, mois_actifs, convocations, presences_commission, prises_de_parole
    FROM agg_deputes_presence p
    WHERE p.legislature IS NOT NULL
      AND NOT EXISTS (SELECT 1
                      FROM mandats pr
                      WHERE pr.acteur_uid = p.acteur_uid
                        AND pr.legislature = p.legislature
                        AND pr.type_organe = 'BUREAU'
                        AND pr.code_qualite = 'Président')
),
     groupe_principal AS (
         SELECT DISTINCT ON (legislature, acteur_uid)
             legislature, acteur_uid, groupe_uid
         FROM mv_deputes_presence_jour
         WHERE groupe_uid IS NOT NULL
         GROUP BY legislature, acteur_uid, groupe_uid
         ORDER BY legislature, acteur_uid, COUNT(*) DESC, MAX(jour) DESC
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
     scrutins_attendus AS (
         SELECT DISTINCT md.acteur_uid, md.legislature, s.uid AS scrutin_uid, s.type_scrutin_code
         FROM mandats_depute md
                  JOIN scrutins s
                       ON s.legislature::int = md.legislature
                           AND s.date_scrutin BETWEEN md.debut AND md.fin
         WHERE s.type_scrutin_code IN ('SPS', 'SPO')
           AND NOT EXISTS (SELECT 1
                           FROM mandats g
                           WHERE g.acteur_uid = md.acteur_uid
                             AND g.type_organe = 'GOUVERNEMENT'
                             AND g.date_debut > md.debut
                             AND g.date_debut <= md.fin
                             AND s.date_scrutin BETWEEN g.date_debut AND COALESCE(g.date_fin, md.fin))
     ),
-- [etape:attendus-et-exprimes]
     votes AS (
         SELECT sa.acteur_uid,
                sa.legislature,
                sa.type_scrutin_code,
                COUNT(*) FILTER (WHERE NOT COALESCE(vd.position = 'non_votant'
                                                        AND vd.cause_position IN ('MG', 'PAN', 'PSE'), FALSE)) AS attendus,
                COUNT(*) FILTER (WHERE vd.position IN ('pour', 'contre', 'abstention'))                       AS exprimes
         FROM scrutins_attendus sa
                  LEFT JOIN votes_deputes vd
                            ON vd.scrutin_uid = sa.scrutin_uid
                                AND vd.depute_id = sa.acteur_uid
         GROUP BY sa.acteur_uid, sa.legislature, sa.type_scrutin_code
     ),
-- [/etape:attendus-et-exprimes]
     questions_depute AS (
         SELECT legislature, acteur_uid, COUNT(*) AS questions
         FROM questions
         WHERE acteur_uid IS NOT NULL
         GROUP BY legislature, acteur_uid
     ),
     amendements_depute AS (
         SELECT legislature::int                        AS legislature,
                acteur_uid,
                COUNT(*)                                AS deposes,
                COUNT(*) FILTER (WHERE sort = 'Adopté') AS adoptes
         FROM amendements
         WHERE acteur_uid IS NOT NULL
         GROUP BY legislature::int, acteur_uid
     ),
     rapports_depute AS (
         SELECT COALESCE(substring(al.uid from '^L([0-9]+)-')::int, dos.legislature) AS legislature,
                r.acteur_uid,
                COUNT(DISTINCT al.dossier_uid) AS rapports
         FROM acte_rapporteur r
                  JOIN acte_legislatif al ON al.uid = r.acte_uid
                  JOIN dossier_parlementaire dos ON dos.uid = al.dossier_uid
         GROUP BY COALESCE(substring(al.uid from '^L([0-9]+)-')::int, dos.legislature), r.acteur_uid
     ),
-- [etape:valeurs-par-theme]
     valeurs AS (
         SELECT d.legislature,
                d.acteur_uid,
                t.theme,
                t.numerateur,
                t.base,
                t.facteur
         FROM deputes d
                  LEFT JOIN votes sps
                            ON sps.acteur_uid = d.acteur_uid AND sps.legislature = d.legislature
                                AND sps.type_scrutin_code = 'SPS'
                  LEFT JOIN votes spo
                            ON spo.acteur_uid = d.acteur_uid AND spo.legislature = d.legislature
                                AND spo.type_scrutin_code = 'SPO'
                  LEFT JOIN questions_depute q
                            ON q.acteur_uid = d.acteur_uid AND q.legislature = d.legislature
                  LEFT JOIN amendements_depute a
                            ON a.acteur_uid = d.acteur_uid AND a.legislature = d.legislature
                  LEFT JOIN rapports_depute r
                            ON r.acteur_uid = d.acteur_uid AND r.legislature = d.legislature
                  CROSS JOIN LATERAL (
             VALUES ('votes_solennels', COALESCE(sps.exprimes, 0), COALESCE(sps.attendus, 0), 100),
                    ('scrutins_ordinaires', COALESCE(spo.exprimes, 0), COALESCE(spo.attendus, 0), 100),
                    ('commission', d.presences_commission, d.convocations, 100),
                    ('interventions', d.prises_de_parole, d.mois_actifs, 1),
                    ('questions', COALESCE(q.questions, 0), d.mois_actifs, 1),
                    ('amendements_deposes', COALESCE(a.deposes, 0), d.mois_actifs, 1),
                    ('amendements_adoptes', COALESCE(a.adoptes, 0), d.mois_actifs, 1),
                    ('rapports', COALESCE(r.rapports, 0), d.mois_actifs, 12)
             ) AS t(theme, numerateur, base, facteur)
     )
-- [/etape:valeurs-par-theme]
SELECT v.legislature,
       v.acteur_uid,
       g.groupe_uid,
       v.theme::varchar(40)                                              AS theme,
       (v.numerateur * v.facteur)::numeric / NULLIF(v.base, 0)           AS valeur,
       v.base::numeric                                                   AS base
FROM valeurs v
         LEFT JOIN groupe_principal g
                   ON g.legislature = v.legislature
                       AND g.acteur_uid = v.acteur_uid;

CREATE UNIQUE INDEX IF NOT EXISTS mv_deputes_score_valeurs_uq ON mv_deputes_score_valeurs (legislature, acteur_uid, theme);
