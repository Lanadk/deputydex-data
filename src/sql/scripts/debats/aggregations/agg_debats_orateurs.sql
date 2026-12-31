-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_debats_orateurs
-- ============================================================
-- Prises de parole et mots de chaque orateur, sur quatre périmètres :
-- un débat, une séance entière, la législature, et la législature
-- par type de débat.
-- Les paragraphes sont ceux d'agg_debats (hors interruptions et
-- hors présidence de séance).
--
-- Une prise de parole réunit les paragraphes qui se suivent d'un
-- même orateur, dans le même chapitre d'un débat.
--
-- Les mots sont comptés hors didascalies (« (Applaudissements.) »),
-- la ponctuation isolée n'en est pas un.
--
-- Pas de temps de parole : l'Assemblée ne le publie pas.
--
-- Type de débat, d'après les intertitres du point de l'ordre du jour :
-- « qag » (questions au Gouvernement), « qosd » (questions orales
-- sans débat), « budget » (loi de finances et de financement de la
-- Sécurité sociale), « texte » (autre texte discuté), « autre ».
--
-- Camp : « gouvernement » si le compte rendu donne à l'orateur, dans
-- la séance, une qualité de membre du Gouvernement ; sinon le code
-- du groupe de son député au jour de la séance ; sinon « autres ».
-- Un groupe qui change de sigle compte sous chacun de ses sigles, et
-- un député qui change de groupe a une ligne par camp.
--
-- Colonnes :
--   - legislature                : législature de la séance (agg_debats)
--   - scope_id                   : debat_id (agg_debats), uid du compte
--                                  rendu (séance), 'legislature', ou
--                                  'type:<type de débat>'
--   - orateur_key                : acteur, sinon nom imprimé
--   - acteur_uid                 : NULL sans fiche acteur
--   - orateur_nom
--   - camp
--   - nb_prises_de_parole, nb_mots
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_debats_orateurs AS
WITH types AS (
    SELECT compte_rendu_uid || '-' || COALESCE(valeur_pts_odj, '0') AS debat_id,
           bool_or(code_grammaire LIKE 'QG\_%')                      AS qag,
           bool_or(code_grammaire LIKE 'QOSD\_%')                    AS qosd,
           bool_or(code_grammaire LIKE 'DISC\_%' OR code_grammaire = 'TITRE_TEXTE_DISCUSSION') AS texte
    FROM debats_points
    GROUP BY 1
),
     paragraphes AS (
    SELECT d.legislature,
           d.jour,
           i.compte_rendu_uid,
           d.debat_id,
           i.id,
           i.ordre,
           i.acteur_uid,
           btrim(i.orateurs_libelle)                        AS libelle,
           COALESCE(i.acteur_uid, btrim(i.orateurs_libelle)) AS orateur_key,
           NULLIF(NULLIF(btrim(p.titre), ''), d.titre)      AS chapitre,
           ty.qag,
           ty.qosd,
           ty.texte,
           bool_or(i.type_debat IN ('PLF', 'PLFSS')) OVER (PARTITION BY d.debat_id) AS budget,
           -- [etape:mots]
           (SELECT COUNT(*)
            FROM regexp_matches(
                     regexp_replace(
                         i.texte,
                         '\((?:[^()]|\([^()]*\))*(?:[Aa]pplaudi|[Ee]xclamation|\y[Rr]ires?\y|[Pp]rotestation|[Ss]ourires?|[Bb]ruit|[Mm]urmures)(?:[^()]|\([^()]*\))*\)',
                         ' ', 'g'),
                     '\S*[[:alnum:]]\S*', 'g'))             AS mots,
           -- [/etape:mots]
           -- [etape:qualite-de-gouvernement]
           EXISTS (SELECT 1
                   FROM debats_interventions_orateurs o
                   WHERE o.intervention_id = i.id
                     AND o.acteur_uid IS NOT DISTINCT FROM i.acteur_uid
                     AND o.qualite ~* 'ministre|garde des sceaux|secr[ée]taire d[’'']État|porte-parole du Gouvernement'
           )                                                AS qualite_gouvernement
           -- [/etape:qualite-de-gouvernement]
    FROM agg_debats d
             CROSS JOIN LATERAL unnest(d.intervention_ids) AS u(id)
             JOIN debats_interventions i ON i.id = u.id
             LEFT JOIN debats_points p ON p.id = i.point_id
             LEFT JOIN types ty ON ty.debat_id = d.debat_id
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
     -- [etape:prises-de-parole]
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
                jour,
                compte_rendu_uid,
                numero,
                debat_id,
                CASE
                    WHEN qag THEN 'qag'
                    WHEN qosd THEN 'qosd'
                    WHEN budget THEN 'budget'
                    WHEN texte THEN 'texte'
                    ELSE 'autre'
                    END                             AS type_debat,
                orateur_key,
                acteur_uid,
                gouvernement,
                MAX(libelle)                        AS libelle,
                SUM(mots)::int                      AS mots
         FROM numerotes
         GROUP BY legislature, jour, compte_rendu_uid, numero, debat_id, type_debat, orateur_key, acteur_uid, gouvernement
     ),
     -- [/etape:prises-de-parole]
     -- [etape:groupe-a-la-date]
     identites AS (
         SELECT s.legislature,
                s.jour,
                s.acteur_uid,
                NULLIF(concat_ws(' ', a.prenom, a.nom), '') AS nom,
                grp.code                                    AS groupe_code
         FROM (SELECT DISTINCT legislature, jour, acteur_uid FROM prises_de_parole WHERE acteur_uid IS NOT NULL) s
                  LEFT JOIN acteurs a ON a.uid = s.acteur_uid
             -- Le groupe au jour de la séance ; en cas de changement ce jour-là, le plus récent.
                  LEFT JOIN LATERAL (
             SELECT rg.code
             FROM acteurs_groupes ag
                      JOIN ref_groupes rg
                           ON rg.groupe_id = ag.groupe_id AND rg.groupe_legislature = ag.groupe_legislature
             WHERE ag.acteur_uid = s.acteur_uid
               AND ag.groupe_legislature = s.legislature
               AND s.jour >= ag.date_debut
               AND (ag.date_fin IS NULL OR s.jour <= ag.date_fin)
             ORDER BY ag.date_debut DESC, rg.code
             LIMIT 1
             ) grp ON true
     ),
     -- [/etape:groupe-a-la-date]
     -- [etape:camp]
     attribuees AS (
         SELECT t.legislature,
                t.compte_rendu_uid,
                t.debat_id,
                t.type_debat,
                t.orateur_key,
                t.acteur_uid,
                COALESCE(i.nom, t.libelle) AS orateur_nom,
                CASE
                    WHEN t.gouvernement THEN 'gouvernement'
                    ELSE COALESCE(i.groupe_code, 'autres')
                    END                    AS camp,
                t.mots
         FROM prises_de_parole t
                  LEFT JOIN identites i
                            ON i.legislature = t.legislature AND i.jour = t.jour AND i.acteur_uid = t.acteur_uid
     )
     -- [/etape:camp]
SELECT legislature,
       COALESCE(debat_id, compte_rendu_uid, 'type:' || type_debat, 'legislature')::text AS scope_id,
       orateur_key::text                                        AS orateur_key,
       MAX(acteur_uid)::text                                    AS acteur_uid,
       MAX(orateur_nom)::text                                   AS orateur_nom,
       camp::text                                               AS camp,
       COUNT(*)::int                                            AS nb_prises_de_parole,
       SUM(mots)::int                                           AS nb_mots
FROM attribuees
GROUP BY GROUPING SETS (
    (legislature, orateur_key, camp, debat_id),
    (legislature, orateur_key, camp, compte_rendu_uid),
    (legislature, orateur_key, camp, type_debat),
    (legislature, orateur_key, camp)
    );

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_orateurs_uq ON agg_debats_orateurs (legislature, scope_id, orateur_key, camp);
