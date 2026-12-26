-- OK VALIDE (2026-12-26, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_badges
-- ============================================================
-- Badges des députés (étui de la fiche député) : obtention et
-- avancement, sur l'ensemble des législatures couvertes. Seuils : ref_deputes_badges.
--
-- La date d'obtention est le premier moment de l'historique où la
-- condition est remplie. Rien n'est conservé d'un calcul à l'autre :
-- la vue se recalcule entièrement, et ajouter une législature aux
-- données met à jour les badges et leurs dates. Un badge obtenu reste
-- acquis, puisque son moment reste dans l'historique.
--
-- Deux familles de badges :
--   - compteurs, cumulés sur toutes les législatures : la date est
--     celle de la N-ième occurrence (N = threshold) ;
--   - taux et classements, mesurés par législature à chaque fin de mois
--     terminé, sur les valeurs cumulées depuis le début de la législature.
--     Taux et classements ne se jugent que sur la valeur finale d'une
--     législature terminée (absente de param_current_legislatures), comme
--     pour les groupes. La date est le dernier jour d'activité du mois
--     retenu.
--
-- Badges :
--   - pillar        : parmi les `threshold` % de députés au plus fort taux
--                     de participation aux scrutins publics (votes
--                     exprimés, délégations comprises), à partir de
--                     `min_base` scrutins attendus
--   - loyalist      : au moins `threshold` % de votes identiques à la
--                     position majoritaire de son groupe, à partir de
--                     `min_base` votes
--   - orator        : parmi les `threshold` % de députés qui prennent le
--                     plus la parole en séance, par mois d'activité, à
--                     partir de `min_base` mois
--   - heckler       : idem pour les interruptions
--   - rebel         : `threshold` votes contraires à la position
--                     majoritaire de son groupe
--   - decisive-vote : `threshold` votes du côté du résultat sur des
--                     scrutins tranchés à moins de `min_base` voix
--   - writer        : `threshold` amendements déposés (auteur ou rapporteur)
--   - contributor   : `threshold` dossiers législatifs dont il est auteur
--                     ou rapporteur
--   - rapporteur    : `threshold` textes devenus loi dont il a été
--                     rapporteur au fond ou rapporteur général (date de
--                     promulgation) ; ni avis, ni rapport spécial du budget
--   - night-owl     : prise de parole dans `threshold` séances ouvertes à
--                     21 h ou après
--   - veteran       : député dans `threshold` législatures couvertes
--
-- Position du groupe (loyalist, rebel) : position_reference de
-- mv_scrutins_groupes_positions, la même que la fidélité affichée sur la
-- fiche député.
--
-- Une ligne par (député, badge) obtenu ou entamé ; pas de ligne : rien
-- encore.
--
-- Colonnes :
--   - acteur_uid  : député
--   - badge       : clé du badge (ref_deputes_badges.badge)
--   - earned_on     : date d'obtention ; NULL : pas encore obtenu
--   - legislature   : celle de current_value (taux et classements) ; pour un
--                     compteur, celle de l'obtention, NULL tant qu'il n'est pas obtenu
--   - current_value : où il en est, dans l'unité du badge
--                     (ref_deputes_badges.unit) : nombre d'occurrences,
--                     taux en %, ou place en « top N % » à la dernière fin de
--                     mois
--   - times_earned  : nombre d'obtentions (0 : pas encore obtenu) : une par
--                     législature pour un taux ou un classement, une par
--                     seuil franchi pour un compteur
--   - history       : taux et classements, chaque obtention (législature,
--                     date, et valeur à la fin de cette législature) ; NULL
--                     pour un compteur
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_badges AS
WITH thresholds AS (
    SELECT badge, threshold, min_base FROM ref_deputes_badges
),
     depute_mandats AS (
         SELECT m.acteur_uid,
                m.legislature,
                MIN(COALESCE(m.mandature_date_prise_fonction, m.date_debut)) AS started_on
         FROM mandats m
         WHERE m.type_organe = 'ASSEMBLEE'
         GROUP BY m.acteur_uid, m.legislature
     ),
     deputes_ids AS (
         SELECT DISTINCT acteur_uid FROM depute_mandats
     ),

     -- ---------- Taux et classements, à chaque fin de mois ----------
     depute_months AS (
         SELECT legislature,
                acteur_uid,
                date_trunc('month', jour)::date                           AS month,
                SUM(votes_personnels + votes_par_delegation)              AS votes_cast,
                SUM(GREATEST(scrutins_jour - non_votants_statutaires, 0)) AS votes_expected,
                SUM(prises_de_parole)                                     AS speeches,
                SUM(interruptions)                                        AS interruptions,
                MAX(jour)                                                 AS last_day
         FROM mv_deputes_presence_jour
         GROUP BY legislature, acteur_uid, date_trunc('month', jour)
     ),
     running_totals AS (
         SELECT legislature,
                acteur_uid,
                month,
                SUM(votes_cast) OVER w                              AS votes_cast,
                SUM(votes_expected) OVER w                          AS votes_expected,
                SUM(speeches) OVER w                                AS speeches,
                SUM(interruptions) OVER w                           AS interruptions,
                COUNT(*) OVER w                                     AS active_months,
                MAX(last_day) OVER (PARTITION BY legislature, month) AS as_of
         FROM depute_months
         WINDOW w AS (PARTITION BY legislature, acteur_uid ORDER BY month)
     ),
     monthly_values AS (
         SELECT t.legislature, t.acteur_uid, t.month, t.as_of, v.badge, v.value
         -- Le mois en cours peut encore changer : il attend d'être terminé.
         FROM (SELECT * FROM running_totals WHERE month < date_trunc('month', CURRENT_DATE)) t
                  CROSS JOIN LATERAL (
             VALUES ('pillar', t.votes_cast::numeric / NULLIF(t.votes_expected, 0), t.votes_expected),
                    ('orator', t.speeches::numeric / t.active_months, t.active_months),
                    ('heckler', t.interruptions::numeric / t.active_months, t.active_months)
             ) AS v(badge, value, base)
                  JOIN thresholds s ON s.badge = v.badge AND v.base >= s.min_base
         WHERE v.value > 0
     ),
     rankings AS (
         SELECT v.*,
                RANK() OVER (PARTITION BY badge, legislature, month ORDER BY value DESC) AS rank,
                COUNT(*) OVER (PARTITION BY badge, legislature, month)                   AS population
         FROM monthly_values v
     ),
     -- En tête en cours de route ne suffit pas : seule compte la place finale,
     -- sur les valeurs de toute la législature (un député parti avant la fin
     -- est classé sur ses dernières valeurs).
     final_rankings AS (
         SELECT f.acteur_uid,
                f.badge,
                f.legislature,
                f.value,
                MAX(f.as_of) OVER (PARTITION BY f.badge, f.legislature)                     AS as_of,
                RANK() OVER (PARTITION BY f.badge, f.legislature ORDER BY f.value DESC)     AS rank,
                COUNT(*) OVER (PARTITION BY f.badge, f.legislature)                         AS population
         FROM (SELECT DISTINCT ON (acteur_uid, badge, legislature) *
               FROM monthly_values
               ORDER BY acteur_uid, badge, legislature, month DESC) f
         WHERE f.legislature NOT IN (SELECT number FROM param_current_legislatures)
     ),
     top_ranked AS (
         SELECT r.acteur_uid, r.badge, r.as_of AS earned_on, r.legislature
         FROM final_rankings r
                  JOIN thresholds s ON s.badge = r.badge
         WHERE r.rank <= CEIL(r.population * s.threshold / 100)
     ),

     -- ---------- Votes comparés à la position du groupe ----------
     group_votes AS (
         SELECT vd.depute_id                        AS acteur_uid,
                s.legislature::int              AS legislature,
                s.date_scrutin                      AS day,
                vd.position = gp.position_reference AS with_group
         FROM votes_deputes vd
                  JOIN scrutins s ON s.uid = vd.scrutin_uid
                  JOIN mv_scrutins_groupes_positions gp
                       ON gp.scrutin_uid = vd.scrutin_uid AND gp.groupe_id = vd.groupe_id
         WHERE vd.position IN ('pour', 'contre', 'abstention')
           AND gp.position_reference IS NOT NULL
     ),
     loyalty_months AS (
         SELECT legislature,
                acteur_uid,
                date_trunc('month', day)::date     AS month,
                COUNT(*)                           AS votes,
                COUNT(*) FILTER (WHERE with_group) AS votes_with_group,
                MAX(day)                           AS last_day
         FROM group_votes
         WHERE day < date_trunc('month', CURRENT_DATE)
         GROUP BY legislature, acteur_uid, date_trunc('month', day)
     ),
     loyalty_totals AS (
         SELECT legislature,
                acteur_uid,
                month,
                SUM(votes) OVER w                                    AS votes,
                SUM(votes_with_group) OVER w                         AS votes_with_group,
                MAX(last_day) OVER (PARTITION BY legislature, month) AS as_of
         FROM loyalty_months
         WINDOW w AS (PARTITION BY legislature, acteur_uid ORDER BY month)
     ),
     -- Comme les classements : seule la valeur finale d'une législature
     -- terminée donne le badge.
     loyalists AS (
         SELECT l.acteur_uid, s.badge, l.as_of AS earned_on, l.legislature
         FROM (SELECT DISTINCT ON (acteur_uid, legislature) *
               FROM loyalty_totals
               ORDER BY acteur_uid, legislature, month DESC) l
                  JOIN thresholds s ON s.badge = 'loyalist'
         WHERE l.legislature NOT IN (SELECT number FROM param_current_legislatures)
           AND l.votes >= s.min_base
           AND l.votes_with_group * 100 >= l.votes * s.threshold
     ),

     -- ---------- Compteurs ----------
     -- Une ligne par occurrence ; la N-ième (N = threshold) donne la date.
     occurrences AS (
         SELECT acteur_uid, 'rebel' AS badge, day, legislature, '' AS tie_break
         FROM group_votes
         WHERE NOT with_group

         UNION ALL

         SELECT vd.depute_id, 'decisive-vote', s.date_scrutin, s.legislature::int, s.uid
         FROM scrutins s
                  JOIN scrutins_agregats a ON a.scrutin_uid = s.uid
                  JOIN thresholds t ON t.badge = 'decisive-vote'
                  JOIN votes_deputes vd ON vd.scrutin_uid = s.uid
         WHERE ABS(a.total_pour - a.total_contre) < t.min_base
           AND ((s.resultat_code = 'adopté' AND vd.position = 'pour')
             OR (s.resultat_code = 'rejeté' AND vd.position = 'contre'))

         UNION ALL

         SELECT acteur_uid, 'writer', date_depot, legislature::int, uid
         FROM amendements
         WHERE acteur_uid IS NOT NULL
           AND type_auteur IN ('Député', 'Rapporteur')

         UNION ALL

         -- Un dossier ne compte qu'une fois, à sa première contribution.
         SELECT c.acteur_uid, 'contributor', MIN(c.day), MIN(c.legislature), c.dossier_uid
         FROM (SELECT i.acteur_uid, i.dossier_uid, d.legislature,
                      (SELECT MIN(al.date_acte)::date
                       FROM acte_legislatif al
                       WHERE al.dossier_uid = i.dossier_uid) AS day
               FROM dossier_initiateur i
                        JOIN dossier_parlementaire d ON d.uid = i.dossier_uid
               WHERE i.acteur_uid IS NOT NULL

               UNION ALL

               SELECT r.acteur_uid, al.dossier_uid, COALESCE(substring(al.uid from '^L([0-9]+)-')::int, d.legislature), al.date_acte::date
               FROM acte_rapporteur r
                        JOIN acte_legislatif al ON al.uid = r.acte_uid
                        JOIN dossier_parlementaire d ON d.uid = al.dossier_uid) c
         WHERE c.day IS NOT NULL
         GROUP BY c.acteur_uid, c.dossier_uid

         UNION ALL

         SELECT r.acteur_uid, 'rapporteur', MIN(law.date_acte)::date, MIN(COALESCE(substring(law.uid from '^L([0-9]+)-')::int, d.legislature)), al.dossier_uid
         FROM acte_rapporteur r
                  JOIN acte_legislatif al ON al.uid = r.acte_uid
                  JOIN acte_legislatif law
                       ON law.dossier_uid = al.dossier_uid AND law.code_acte = 'PROM-PUB'
                  JOIN dossier_parlementaire d ON d.uid = al.dossier_uid
         WHERE law.date_acte IS NOT NULL
           AND r.type_rapporteur IN ('rapporteur', 'rapporteur général')
         GROUP BY r.acteur_uid, al.dossier_uid

         UNION ALL

         SELECT DISTINCT o.acteur_uid,
                         'night-owl',
                         (cr.date_seance AT TIME ZONE 'Europe/Paris')::date,
                         cr.legislature,
                         cr.uid
         FROM debats_comptes_rendus cr
                  JOIN debats_interventions i ON i.compte_rendu_uid = cr.uid
                  JOIN debats_interventions_orateurs o ON o.intervention_id = i.id
         WHERE EXTRACT(HOUR FROM cr.date_seance AT TIME ZONE 'Europe/Paris') >= 21
           AND o.acteur_uid IS NOT NULL

         UNION ALL

         SELECT acteur_uid, 'veteran', started_on, legislature, ''
         FROM depute_mandats
     ),
     -- Les archives citent des faits antérieurs aux législatures couvertes
     -- (dossiers ouverts avant) : ils ne comptent pas.
     numbered AS (
         SELECT o.*,
                ROW_NUMBER() OVER (PARTITION BY acteur_uid, badge ORDER BY day, tie_break) AS number
         FROM occurrences o
         WHERE o.day >= (SELECT MIN(started_on) FROM depute_mandats)
     ),
     counted AS (
         SELECT n.acteur_uid,
                s.badge::text                                            AS badge,
                MIN(n.day) FILTER (WHERE n.number = s.threshold)         AS earned_on,
                MIN(n.legislature) FILTER (WHERE n.number = s.threshold) AS legislature,
                COUNT(*)::numeric                                        AS current_value,
                FLOOR(COUNT(*) / s.threshold)::int                       AS times
         FROM numbered n
                  JOIN thresholds s ON s.badge = n.badge
         GROUP BY n.acteur_uid, s.badge, s.threshold
     ),

     -- ---------- Nombre d'obtentions ----------
     -- Taux et classements : une par législature où la condition a été remplie.
     -- Compteurs : une à chaque fois que le seuil est de nouveau franchi.
     -- Valeur de chaque législature, à sa dernière fin de mois.
     legislature_values AS (
         (SELECT acteur_uid, badge::text AS badge, legislature, CEIL(rank * 100.0 / population) AS value
          FROM final_rankings)
         UNION ALL
         (SELECT DISTINCT ON (acteur_uid, legislature)
              acteur_uid, 'loyalist', legislature, TRUNC(votes_with_group * 100 / votes, 1)
          FROM loyalty_totals
          ORDER BY acteur_uid, legislature, as_of DESC)
     ),
     obtentions AS (
         SELECT acteur_uid,
                badge,
                COUNT(*)::int AS times_earned,
                jsonb_agg(jsonb_build_object('legislature', legislature, 'earnedOn', l.earned_on, 'value', v.value)
                          ORDER BY legislature) AS history
         FROM (SELECT acteur_uid, badge, legislature, MIN(earned_on) AS earned_on
               FROM (SELECT acteur_uid, badge, legislature, earned_on FROM top_ranked
                     UNION ALL
                     SELECT acteur_uid, badge, legislature, earned_on FROM loyalists) r
               GROUP BY acteur_uid, badge, legislature) l
                  LEFT JOIN legislature_values v USING (acteur_uid, badge, legislature)
         GROUP BY acteur_uid, badge
         UNION ALL
         SELECT acteur_uid, badge, times, NULL::jsonb FROM counted WHERE times > 0
     ),

     -- ---------- Obtentions et avancement ----------
     earned AS (
         SELECT acteur_uid, badge, earned_on, legislature FROM top_ranked
         UNION ALL
         SELECT acteur_uid, badge, earned_on, legislature FROM loyalists
         UNION ALL
         SELECT acteur_uid, badge, earned_on, legislature FROM counted WHERE earned_on IS NOT NULL
     ),
     first_earned AS (
         SELECT DISTINCT ON (acteur_uid, badge) acteur_uid, badge, earned_on, legislature
         FROM earned
         ORDER BY acteur_uid, badge, earned_on, legislature
     ),
     -- Taux et classements : la dernière mesure de la dernière législature du député.
     latest_ranks AS (
         SELECT DISTINCT ON (acteur_uid, badge)
             acteur_uid, badge, legislature, CEIL(rank * 100.0 / population) AS current_value
         FROM rankings
         ORDER BY acteur_uid, badge, legislature DESC, month DESC
     ),
     latest_loyalty AS (
         SELECT DISTINCT ON (l.acteur_uid)
             l.acteur_uid, s.badge, l.legislature,
             -- Tronqué : n'affiche jamais un objectif qui n'est pas atteint.
             CASE WHEN l.votes >= s.min_base THEN TRUNC(l.votes_with_group * 100 / l.votes, 1) END AS current_value
         FROM loyalty_totals l
                  JOIN thresholds s ON s.badge = 'loyalist'
         ORDER BY l.acteur_uid, l.legislature DESC, l.as_of DESC
     ),
     current_values AS (
         SELECT acteur_uid, badge, NULL::int AS legislature, current_value FROM counted
         UNION ALL
         SELECT acteur_uid, badge, legislature, current_value FROM latest_ranks
         UNION ALL
         SELECT acteur_uid, badge, legislature, current_value FROM latest_loyalty WHERE current_value IS NOT NULL
     )
SELECT
    acteur_uid::text                                AS acteur_uid,
    badge::text                                     AS badge,
    e.earned_on,
    COALESCE(c.legislature, e.legislature)::int     AS legislature,
    c.current_value::numeric                        AS current_value,
    COALESCE(o.times_earned, 0)::int                AS times_earned,
    o.history
FROM first_earned e
         FULL JOIN current_values c USING (acteur_uid, badge)
         LEFT JOIN obtentions o USING (acteur_uid, badge)
         JOIN deputes_ids d USING (acteur_uid);

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_badges_uq ON agg_deputes_badges (acteur_uid, badge);
