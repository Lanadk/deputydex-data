-- OK VALIDE (2026-12-26, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_badges
-- ============================================================
-- Badges des groupes (étui de la fiche groupe) : obtention et avancement, sur
-- l'ensemble des législatures couvertes. Seuils : ref_groupes_badges.
--
-- Un groupe est suivi par son code (ref_groupes.code) : ses législatures se
-- cumulent tant que le code est le même. Non-inscrits et groupes sans code
-- (TBD) exclus.
--
-- La date d'obtention est le premier moment de l'historique où la condition
-- est remplie ; la vue se recalcule entièrement.
--
-- Deux familles de badges :
--   - compteurs, cumulés sur toutes les législatures : la date est celle de la
--     N-ième occurrence (N = threshold) ;
--   - taux et classements, mesurés par législature à chaque fin de mois
--     terminé, sur les valeurs cumulées depuis le début de la législature.
--     Taux et classements ne se jugent que sur la valeur finale d'une
--     législature terminée (absente de param_current_legislatures). La date
--     est le dernier jour d'activité du mois retenu.
--
-- Badges :
--   - united            : part moyenne des votants qui suivent la position
--                         majoritaire du groupe (scrutins SPO et SPS, au moins
--                         5 votants), à partir de `min_base` scrutins
--   - coalition-builder : `threshold` % des scrutins où au moins cinq autres
--                         groupes ont la même position majoritaire, à partir de
--                         `min_base` scrutins
--   - opposition        : position majoritaire « contre » sur `threshold` % des
--                         votes sur l'ensemble d'un projet de loi, à partir de
--                         `min_base` votes
--   - full-house        : `threshold`-ième groupe ou mieux au taux de
--                         participation aux scrutins publics, à partir de
--                         `min_base` mois
--   - spokesperson      : idem pour les prises de parole par membre et par mois
--   - hecklers          : idem pour les interruptions
--   - majority-maker    : `threshold` scrutins tranchés à moins de `min_base`
--                         voix où la position majoritaire est le résultat
--   - workshop          : `threshold` amendements déposés par ses membres
--   - lawmaker          : `threshold` textes promulgués dont un initiateur
--                         était membre du groupe au premier acte
--   - night-watch       : `threshold` séances ouvertes à 21 h ou après où un
--                         membre a pris la parole
--   - institution       : présent dans `threshold` législatures couvertes
--
-- Une ligne par (groupe, badge) obtenu ou entamé ; pas de ligne : rien encore.
--
-- Colonnes :
--   - groupe_code   : code court du groupe
--   - badge         : clé du badge (ref_groupes_badges.badge)
--   - earned_on     : date d'obtention ; NULL : pas encore obtenu
--   - legislature   : celle de current_value (taux et classements) ; pour un
--                     compteur, celle de l'obtention, NULL tant qu'il n'est pas obtenu
--   - current_value : où il en est, dans l'unité du badge : nombre
--                     d'occurrences, taux en %, ou place à la dernière fin de
--                     mois
--   - times_earned  : nombre d'obtentions (0 : pas encore obtenu) : une par
--                     législature pour un taux ou un classement, une par
--                     seuil franchi pour un compteur
--   - history       : taux et classements, chaque obtention (législature,
--                     date, et valeur à la fin de cette législature) ; NULL
--                     pour un compteur
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_badges AS
WITH thresholds AS (
    SELECT badge, unit, threshold, min_base FROM ref_groupes_badges
),
     groupes AS (
         SELECT groupe_id, groupe_legislature AS legislature, code
         FROM ref_groupes
         WHERE code NOT LIKE 'NI%'
           AND code <> 'TBD'
     ),
     membres AS (
         SELECT ag.acteur_uid,
                g.legislature,
                g.code,
                ag.groupe_id,
                ag.date_debut,
                ag.date_fin
         FROM acteurs_groupes ag
                  JOIN groupes g ON g.groupe_id = ag.groupe_id AND g.legislature = ag.groupe_legislature
     ),

     -- ---------- Positions majoritaires des groupes ----------
     positions AS (
         SELECT s.uid                  AS scrutin_uid,
                s.legislature::int AS legislature,
                s.date_scrutin         AS day,
                g.code,
                s.titre,
                s.resultat_code,
                COALESCE(a.pour, 0) + COALESCE(a.contre, 0) + COALESCE(a.abstentions, 0) AS voters,
                GREATEST(a.pour, a.contre, a.abstentions)                                AS aligned,
                -- Égalité entre deux positions : aucune n'est majoritaire.
                CASE
                    WHEN a.pour > GREATEST(a.contre, a.abstentions) THEN 'pour'
                    WHEN a.contre > GREATEST(a.pour, a.abstentions) THEN 'contre'
                    WHEN a.abstentions > GREATEST(a.pour, a.contre) THEN 'abstention'
                    END                                                                  AS position
         FROM scrutins s
                  JOIN scrutins_groupes_agregats a ON a.scrutin_uid = s.uid
                  JOIN groupes g ON g.groupe_id = a.groupe_id
         WHERE s.type_scrutin_code IN ('SPO', 'SPS')
     ),
     same_position AS (
         SELECT scrutin_uid, position, COUNT(*) AS groups
         FROM positions
         WHERE position IS NOT NULL
         GROUP BY scrutin_uid, position
     ),
     -- Une ligne par (scrutin, groupe, taux) : `value` entre 0 et 1.
     vote_facts AS (
         SELECT p.legislature, p.code, p.day, 'united' AS badge, p.aligned::numeric / p.voters AS value
         FROM positions p
         WHERE p.voters >= 5

         UNION ALL

         SELECT p.legislature, p.code, p.day, 'coalition-builder', (s.groups > 5)::int
         FROM positions p
                  JOIN same_position s ON s.scrutin_uid = p.scrutin_uid AND s.position = p.position

         UNION ALL

         SELECT p.legislature, p.code, p.day, 'opposition', (p.position IS NOT DISTINCT FROM 'contre')::int
         FROM positions p
         WHERE p.voters > 0
           AND p.titre ILIKE 'l''ensemble du projet de loi%'
     ),

     -- ---------- Taux, à chaque fin de mois ----------
     vote_months AS (
         SELECT legislature,
                code,
                badge,
                date_trunc('month', day)::date AS month,
                SUM(value)                     AS total,
                COUNT(*)                       AS base,
                MAX(day)                       AS last_day
         FROM vote_facts
         -- Le mois en cours peut encore changer : il attend d'être terminé.
         WHERE day < date_trunc('month', CURRENT_DATE)
         GROUP BY legislature, code, badge, date_trunc('month', day)
     ),
     rates AS (
         SELECT legislature,
                code,
                badge,
                month,
                SUM(total) OVER w * 100 / SUM(base) OVER w                  AS value,
                SUM(base) OVER w                                            AS base,
                month = MAX(month) OVER (PARTITION BY badge, legislature, code) AS final_month,
                MAX(last_day) OVER (PARTITION BY badge, legislature, month) AS as_of
         FROM vote_months
         WINDOW w AS (PARTITION BY badge, legislature, code ORDER BY month)
     ),

     -- ---------- Classements, à chaque fin de mois ----------
     member_days AS (
         -- Un député membre de deux groupes le même jour ne compte que pour le plus récent.
         SELECT DISTINCT ON (p.legislature, p.acteur_uid, p.jour)
             p.legislature,
             p.acteur_uid,
             p.jour,
             m.code,
             p.votes_personnels + p.votes_par_delegation                AS votes_cast,
             GREATEST(p.scrutins_jour - p.non_votants_statutaires, 0)   AS votes_expected,
             p.prises_de_parole                                         AS speeches,
             p.interruptions
         FROM mv_deputes_presence_jour p
                  JOIN membres m
                       ON m.acteur_uid = p.acteur_uid
                           AND m.legislature = p.legislature
                           AND m.date_debut <= p.jour
                           AND (m.date_fin IS NULL OR m.date_fin >= p.jour)
         WHERE p.jour < date_trunc('month', CURRENT_DATE)
         ORDER BY p.legislature, p.acteur_uid, p.jour, m.date_debut DESC, m.groupe_id
     ),
     group_months AS (
         SELECT legislature,
                code,
                date_trunc('month', jour)::date AS month,
                SUM(votes_cast)                 AS votes_cast,
                SUM(votes_expected)             AS votes_expected,
                SUM(speeches)                   AS speeches,
                SUM(interruptions)              AS interruptions,
                COUNT(DISTINCT acteur_uid)      AS member_months,
                MAX(jour)                       AS last_day
         FROM member_days
         GROUP BY legislature, code, date_trunc('month', jour)
     ),
     running_totals AS (
         SELECT legislature,
                code,
                month,
                SUM(votes_cast) OVER w                              AS votes_cast,
                SUM(votes_expected) OVER w                          AS votes_expected,
                SUM(speeches) OVER w                                AS speeches,
                SUM(interruptions) OVER w                           AS interruptions,
                SUM(member_months) OVER w                           AS member_months,
                COUNT(*) OVER w                                     AS active_months,
                MAX(last_day) OVER (PARTITION BY legislature, month) AS as_of
         FROM group_months
         WINDOW w AS (PARTITION BY legislature, code ORDER BY month)
     ),
     rankings AS (
         SELECT t.legislature,
                t.code,
                t.month,
                t.as_of,
                v.badge,
                RANK() OVER (PARTITION BY v.badge, t.legislature, t.month ORDER BY v.value DESC) AS value,
                t.month = MAX(t.month) OVER (PARTITION BY t.legislature)                          AS last_month
         FROM running_totals t
                  CROSS JOIN LATERAL (
             VALUES ('full-house', t.votes_cast::numeric / NULLIF(t.votes_expected, 0)),
                    ('spokesperson', t.speeches::numeric / t.member_months),
                    ('hecklers', t.interruptions::numeric / t.member_months)
             ) AS v(badge, value)
                  JOIN thresholds s ON s.badge = v.badge AND t.active_months >= s.min_base
         WHERE v.value > 0
     ),

     -- Taux et classements réunis : une mesure par fin de mois.
     measures AS (
         SELECT r.legislature,
                r.code,
                r.month,
                r.as_of,
                r.badge,
                -- Tronqué : n'affiche jamais un objectif qui n'est pas atteint.
                TRUNC(r.value, 1)      AS value,
                r.value >= s.threshold
                    AND r.final_month
                    AND r.legislature NOT IN (SELECT number FROM param_current_legislatures) AS reached
         FROM rates r
                  JOIN thresholds s ON s.badge = r.badge AND r.base >= s.min_base

         UNION ALL

         -- Comme les taux, en tête en cours de route ne suffit pas.
         SELECT r.legislature, r.code, r.month, r.as_of, r.badge, r.value,
                r.value <= s.threshold
                    AND r.last_month
                    AND r.legislature NOT IN (SELECT number FROM param_current_legislatures)
         FROM rankings r
                  JOIN thresholds s ON s.badge = r.badge
     ),

     -- ---------- Compteurs ----------
     -- Une ligne par occurrence ; la N-ième (N = threshold) donne la date.
     occurrences AS (
         SELECT p.code, 'majority-maker' AS badge, p.day, p.legislature, p.scrutin_uid::text AS tie_break
         FROM positions p
                  JOIN scrutins_agregats a ON a.scrutin_uid = p.scrutin_uid
                  JOIN thresholds t ON t.badge = 'majority-maker'
         WHERE ABS(a.total_pour - a.total_contre) < t.min_base
           AND ((p.resultat_code = 'adopté' AND p.position = 'pour')
             OR (p.resultat_code = 'rejeté' AND p.position = 'contre'))

         UNION ALL

         -- DISTINCT : deux affiliations au même groupe peuvent se toucher le jour du dépôt.
         SELECT DISTINCT m.code, 'workshop', a.date_depot, m.legislature, a.uid::text
         FROM amendements a
                  JOIN membres m
                       ON m.acteur_uid = a.acteur_uid
                           AND m.legislature = a.legislature::int
                           AND m.date_debut <= a.date_depot
                           AND (m.date_fin IS NULL OR m.date_fin >= a.date_depot)
         WHERE a.type_auteur IN ('Député', 'Rapporteur')

         UNION ALL

         -- Un texte ne compte qu'une fois par groupe, à sa promulgation.
         SELECT m.code, 'lawmaker', MIN(law.date_acte)::date, MIN(m.legislature), i.dossier_uid
         FROM dossier_initiateur i
                  JOIN dossier_parlementaire d ON d.uid = i.dossier_uid
                  JOIN acte_legislatif law
                       ON law.dossier_uid = i.dossier_uid AND law.code_acte = 'PROM-PUB'
                  JOIN LATERAL (SELECT MIN(al.date_acte)::date AS day
                                FROM acte_legislatif al
                                WHERE al.dossier_uid = i.dossier_uid) tabled ON TRUE
                  JOIN membres m
                       ON m.acteur_uid = i.acteur_uid
                           AND m.legislature = d.legislature
                           AND m.date_debut <= tabled.day
                           AND (m.date_fin IS NULL OR m.date_fin >= tabled.day)
         WHERE law.date_acte IS NOT NULL
         GROUP BY m.code, i.dossier_uid

         UNION ALL

         SELECT DISTINCT m.code,
                         'night-watch',
                         (cr.date_seance AT TIME ZONE 'Europe/Paris')::date,
                         cr.legislature,
                         cr.uid::text
         FROM debats_comptes_rendus cr
                  JOIN debats_interventions i ON i.compte_rendu_uid = cr.uid
                  JOIN debats_interventions_orateurs o ON o.intervention_id = i.id
                  JOIN membres m
                       ON m.acteur_uid = o.acteur_uid
                           AND m.legislature = cr.legislature
                           AND m.date_debut <= (cr.date_seance AT TIME ZONE 'Europe/Paris')::date
                           AND (m.date_fin IS NULL
                               OR m.date_fin >= (cr.date_seance AT TIME ZONE 'Europe/Paris')::date)
         WHERE EXTRACT(HOUR FROM cr.date_seance AT TIME ZONE 'Europe/Paris') >= 21

         UNION ALL

         SELECT code, 'institution', MIN(date_debut), legislature, ''
         FROM membres
         GROUP BY code, legislature
     ),
     numbered AS (
         SELECT o.*,
                ROW_NUMBER() OVER (PARTITION BY code, badge ORDER BY day, tie_break) AS number
         FROM occurrences o
     ),
     counted AS (
         SELECT n.code,
                s.badge::text                                            AS badge,
                MIN(n.day) FILTER (WHERE n.number = s.threshold)         AS earned_on,
                MIN(n.legislature) FILTER (WHERE n.number = s.threshold) AS legislature,
                COUNT(*)::numeric                                        AS current_value,
                FLOOR(COUNT(*) / s.threshold)::int                       AS times
         FROM numbered n
                  JOIN thresholds s ON s.badge = n.badge
         GROUP BY n.code, s.badge, s.threshold
     ),

     -- ---------- Nombre d'obtentions ----------
     -- Taux et classements : une par législature où la condition a été remplie.
     -- Compteurs : une à chaque fois que le seuil est de nouveau franchi.
     -- Valeur de chaque législature, à sa dernière fin de mois.
     legislature_values AS (
         SELECT DISTINCT ON (code, badge, legislature) code, badge, legislature, value
         FROM measures
         ORDER BY code, badge, legislature, month DESC
     ),
     obtentions AS (
         SELECT code,
                badge,
                COUNT(*)::int AS times_earned,
                jsonb_agg(jsonb_build_object('legislature', legislature, 'earnedOn', l.earned_on, 'value', v.value)
                          ORDER BY legislature) AS history
         FROM (SELECT code, badge, legislature, MIN(earned_on) AS earned_on
               FROM (SELECT code, badge, legislature, as_of AS earned_on FROM measures WHERE reached) r
               GROUP BY code, badge, legislature) l
                  LEFT JOIN legislature_values v USING (code, badge, legislature)
         GROUP BY code, badge
         UNION ALL
         SELECT code, badge, times, NULL::jsonb FROM counted WHERE times > 0
     ),

     -- ---------- Obtentions et avancement ----------
     earned AS (
         SELECT code, badge, as_of AS earned_on, legislature FROM measures WHERE reached
         UNION ALL
         SELECT code, badge, earned_on, legislature FROM counted WHERE earned_on IS NOT NULL
     ),
     first_earned AS (
         SELECT DISTINCT ON (code, badge) code, badge, earned_on, legislature
         FROM earned
         ORDER BY code, badge, earned_on, legislature
     ),
     -- Taux et classements : la dernière mesure de la dernière législature du groupe.
     latest_measures AS (
         SELECT DISTINCT ON (code, badge) code, badge, legislature, value AS current_value
         FROM measures
         ORDER BY code, badge, legislature DESC, month DESC
     ),
     current_values AS (
         SELECT code, badge, NULL::int AS legislature, current_value FROM counted
         UNION ALL
         SELECT code, badge, legislature, current_value FROM latest_measures
     )
SELECT
    code::text                                  AS groupe_code,
    badge::text                                 AS badge,
    e.earned_on,
    COALESCE(c.legislature, e.legislature)::int AS legislature,
    c.current_value::numeric                        AS current_value,
    COALESCE(o.times_earned, 0)::int                AS times_earned,
    o.history
FROM first_earned e
         FULL JOIN current_values c USING (code, badge)
         LEFT JOIN obtentions o USING (code, badge);

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_badges_uq ON agg_groupes_badges (groupe_code, badge);
