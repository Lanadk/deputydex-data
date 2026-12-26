-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_groupes_questions
-- ============================================================
-- Questions posées par les députés de chaque groupe et réponses du
-- Gouvernement. Le groupe est celui que la source attache à la
-- question, comme sur le site de l'Assemblée : une question datée
-- d'après la fin du mandat de son auteur (publiée au JO après une
-- dissolution) y est classée « non inscrit ».
--
-- Les mots ne sont comptés que sur les questions écrites : ceux des
-- questions orales sont des prises de parole, comptées dans
-- agg_debats_orateurs.
--
-- Colonnes :
--   - legislature : législature de l'archive (legislature_snapshot)
--   - groupe_code : code du groupe, « autres » s'il est inconnu
--   - nb_auteurs  : députés auteurs d'au moins une question
--   - nb_questions, nb_qg, nb_qosd, nb_qe
--   - nb_repondues, nb_qe_repondues : avec une réponse publiée
--   - nb_mots_questions_ecrites     : mots des questions écrites
--   - nb_mots_reponses_ecrites      : mots des réponses du
--     Gouvernement à ces questions
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_questions AS
WITH textes AS (
    SELECT q.legislature_snapshot      AS legislature,
           COALESCE(rg.code, 'autres') AS groupe_code,
           q.acteur_uid,
           q.type_question,
           q.date_reponse,
           CASE WHEN q.type_question = 'QE' THEN q.texte_question END AS question_ecrite,
           CASE WHEN q.type_question = 'QE' THEN q.texte_reponse END  AS reponse_ecrite
    FROM questions q
             -- [etape:groupe-de-la-source]
             LEFT JOIN ref_groupes rg
                       ON rg.groupe_id = q.groupe_uid AND rg.groupe_legislature = q.legislature_snapshot
             -- [/etape:groupe-de-la-source]
),
     nettoyes AS (
         SELECT t.*,
                mots.question_ecrite AS mots_question,
                mots.reponse_ecrite  AS mots_reponse
         FROM textes t
                  CROSS JOIN LATERAL (
             SELECT MAX(n) FILTER (WHERE source = 'question') AS question_ecrite,
                    MAX(n) FILTER (WHERE source = 'reponse')  AS reponse_ecrite
             FROM (SELECT source,
                          (SELECT COUNT(*)
                           -- Balises, puis entités : apostrophes, ponctuation, et toute autre entité comme une lettre.
                           FROM regexp_matches(
                                    regexp_replace(
                                        regexp_replace(
                                            regexp_replace(
                                                regexp_replace(COALESCE(html, ''), '<[^>]*>', ' ', 'g'),
                                                '&#(8216|8217);', '''', 'g'),
                                            '&(nbsp|#160|#8211|#8212|#8220|#8221|#8226|#8230);', ' ', 'g'),
                                        '&#?[a-zA-Z0-9]+;', 'x', 'g'),
                                    '\S*[[:alnum:]]\S*', 'g')) AS n
                   FROM (VALUES ('question', t.question_ecrite), ('reponse', t.reponse_ecrite)) v(source, html)) comptes
             ) mots
     )
-- [etape:totaux-par-groupe]
SELECT legislature,
       groupe_code::text                                               AS groupe_code,
       COUNT(DISTINCT acteur_uid)::int                                 AS nb_auteurs,
       COUNT(*)::int                                                   AS nb_questions,
       (COUNT(*) FILTER (WHERE type_question = 'QG'))::int             AS nb_qg,
       (COUNT(*) FILTER (WHERE type_question = 'QOSD'))::int           AS nb_qosd,
       (COUNT(*) FILTER (WHERE type_question = 'QE'))::int             AS nb_qe,
       (COUNT(date_reponse))::int                                      AS nb_repondues,
       (COUNT(date_reponse) FILTER (WHERE type_question = 'QE'))::int  AS nb_qe_repondues,
       SUM(mots_question)::int                                         AS nb_mots_questions_ecrites,
       SUM(mots_reponse)::int                                          AS nb_mots_reponses_ecrites
FROM nettoyes
GROUP BY legislature, groupe_code;
-- [/etape:totaux-par-groupe]

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_questions_uq ON agg_groupes_questions (legislature, groupe_code);
