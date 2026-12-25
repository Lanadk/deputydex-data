-- ============================================================
-- VIEW : agg_debats_orateurs
-- ============================================================
-- Prises de parole, mots et temps de parole de chaque orateur, sur
-- trois périmètres : un débat, une séance entière, la législature.
-- Les paragraphes sont ceux d'agg_debats (hors interruptions et
-- hors présidence de séance).
--
-- Une prise de parole réunit les paragraphes qui se suivent d'un
-- même orateur, dans le même chapitre d'un débat.
--
-- Les mots sont comptés hors didascalies (« (Applaudissements.) »),
-- la ponctuation isolée n'en est pas un.
--
-- Temps de parole ESTIMÉ : l'Assemblée ne le publie pas. Il va du
-- début d'une prise de parole (position dans la vidéo) au début de
-- la suivante, et n'est retenu que si le débit obtenu est plausible
-- (80 à 300 mots par minute). nb_mots_chronometres dit sur combien
-- de mots il porte.
--
-- Camp : « gouvernement » si le compte rendu donne à l'orateur, dans
-- la séance, une qualité de membre du Gouvernement ; sinon le code
-- du groupe de son député sur la législature ; sinon « autres ».
--
-- Colonnes :
--   - legislature                : législature de l'archive
--   - scope_id                   : debat_id (agg_debats), uid du compte
--                                  rendu (séance), ou 'legislature'
--   - orateur_key                : acteur, sinon nom imprimé
--   - acteur_uid                 : NULL sans fiche acteur
--   - orateur_nom
--   - camp
--   - nb_prises_de_parole, nb_mots, nb_mots_chronometres
--   - temps_de_parole_secondes   : NULL si aucune prise de parole
--                                  n'a pu être chronométrée
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_debats_orateurs AS
WITH paragraphes AS (
    SELECT d.legislature,
           i.compte_rendu_uid,
           d.debat_id,
           i.id,
           i.ordre,
           i.acteur_uid,
           btrim(i.orateurs_libelle)                        AS libelle,
           COALESCE(i.acteur_uid, btrim(i.orateurs_libelle)) AS orateur_key,
           i.stime,
           NULLIF(NULLIF(btrim(p.titre), ''), d.titre)      AS chapitre,
           (SELECT COUNT(*)
            FROM regexp_matches(
                     regexp_replace(
                         i.texte,
                         '\((?:[^()]|\([^()]*\))*(?:[Aa]pplaudi|[Ee]xclamation|\y[Rr]ires?\y|[Pp]rotestation|[Ss]ourires?|[Bb]ruit|[Mm]urmures)(?:[^()]|\([^()]*\))*\)',
                         ' ', 'g'),
                     '\S*[[:alnum:]]\S*', 'g'))             AS mots,
           EXISTS (SELECT 1
                   FROM debats_interventions_orateurs o
                   WHERE o.intervention_id = i.id
                     AND o.acteur_uid IS NOT DISTINCT FROM i.acteur_uid
                     AND o.qualite ~* 'ministre|garde des sceaux|secr[ée]taire d[’'']État|porte-parole du Gouvernement'
           )                                                AS qualite_gouvernement
    FROM agg_debats d
             CROSS JOIN LATERAL unnest(d.intervention_ids) AS u(id)
             JOIN debats_interventions i ON i.id = u.id
             LEFT JOIN debats_points p ON p.id = i.point_id
),
     -- Un paragraphe sans intertitre reste dans le chapitre du précédent.
     groupes_de_chapitre AS (
         SELECT *,
                COUNT(chapitre) OVER (PARTITION BY debat_id ORDER BY ordre, id) AS rang_chapitre,
                -- La qualité n'est imprimée que sur certains paragraphes : elle vaut pour la séance.
                bool_or(qualite_gouvernement) OVER (PARTITION BY compte_rendu_uid, orateur_key) AS gouvernement
         FROM paragraphes
     ),
     chapitres AS (
         SELECT *,
                MAX(chapitre) OVER (PARTITION BY debat_id, rang_chapitre) AS chapitre_courant
         FROM groupes_de_chapitre
     ),
     ruptures AS (
         SELECT *,
                CASE
                    WHEN lag(orateur_key) OVER w IS DISTINCT FROM orateur_key
                        OR lag(debat_id) OVER w IS DISTINCT FROM debat_id
                        OR lag(chapitre_courant) OVER w IS DISTINCT FROM chapitre_courant
                        THEN 1
                    ELSE 0
                    END AS nouvelle_prise_de_parole
         FROM chapitres
         WINDOW w AS (PARTITION BY compte_rendu_uid ORDER BY ordre, id)
     ),
     numerotes AS (
         SELECT *,
                SUM(nouvelle_prise_de_parole) OVER (PARTITION BY compte_rendu_uid ORDER BY ordre, id) AS numero
         FROM ruptures
     ),
     prises_de_parole AS (
         SELECT legislature,
                compte_rendu_uid,
                numero,
                debat_id,
                orateur_key,
                acteur_uid,
                gouvernement,
                MAX(libelle)                        AS libelle,
                SUM(mots)::int                      AS mots,
                (array_agg(stime ORDER BY ordre, id))[1] AS debut
         FROM numerotes
         GROUP BY legislature, compte_rendu_uid, numero, debat_id, orateur_key, acteur_uid, gouvernement
     ),
     durees AS (
         SELECT *,
                lead(debut) OVER (PARTITION BY compte_rendu_uid ORDER BY numero) - debut AS duree
         FROM prises_de_parole
     ),
     chronometrees AS (
         SELECT *,
                CASE
                    WHEN duree > 0 AND mots * 60 / duree BETWEEN 80 AND 300 THEN duree
                    END AS temps
         FROM durees
     ),
     identites AS (
         SELECT s.legislature,
                s.acteur_uid,
                NULLIF(concat_ws(' ', a.prenom, a.nom), '') AS nom,
                grp.code                                    AS groupe_code
         FROM (SELECT DISTINCT legislature, acteur_uid FROM prises_de_parole WHERE acteur_uid IS NOT NULL) s
                  LEFT JOIN acteurs a ON a.uid = s.acteur_uid
             -- Même groupe que sur la page d'un débat : le dernier de la législature, hors non-inscrits.
                  LEFT JOIN LATERAL (
             SELECT rg.code
             FROM acteurs_groupes ag
                      JOIN ref_groupes rg
                           ON rg.groupe_id = ag.groupe_id AND rg.groupe_legislature = ag.groupe_legislature
             WHERE ag.acteur_uid = s.acteur_uid
               AND ag.groupe_legislature = s.legislature
             ORDER BY (rg.code IN ('NI', 'NI-17'))::int, ag.date_fin DESC NULLS FIRST, ag.date_debut DESC
             LIMIT 1
             ) grp ON true
     ),
     attribuees AS (
         SELECT t.legislature,
                t.compte_rendu_uid,
                t.debat_id,
                t.orateur_key,
                t.acteur_uid,
                COALESCE(i.nom, t.libelle) AS orateur_nom,
                CASE
                    WHEN t.gouvernement THEN 'gouvernement'
                    ELSE COALESCE(i.groupe_code, 'autres')
                    END                    AS camp,
                t.mots,
                t.temps
         FROM chronometrees t
                  LEFT JOIN identites i ON i.legislature = t.legislature AND i.acteur_uid = t.acteur_uid
     )
SELECT legislature,
       COALESCE(debat_id, compte_rendu_uid, 'legislature')::text AS scope_id,
       orateur_key::text                                        AS orateur_key,
       MAX(acteur_uid)::text                                    AS acteur_uid,
       MAX(orateur_nom)::text                                   AS orateur_nom,
       camp::text                                               AS camp,
       COUNT(*)::int                                            AS nb_prises_de_parole,
       SUM(mots)::int                                           AS nb_mots,
       COALESCE(SUM(mots) FILTER (WHERE temps IS NOT NULL), 0)::int AS nb_mots_chronometres,
       ROUND(SUM(temps))::int                                   AS temps_de_parole_secondes
FROM attribuees
GROUP BY GROUPING SETS (
    (legislature, orateur_key, camp, debat_id),
    (legislature, orateur_key, camp, compte_rendu_uid),
    (legislature, orateur_key, camp)
    );

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_orateurs_uq ON agg_debats_orateurs (legislature, scope_id, orateur_key, camp);
