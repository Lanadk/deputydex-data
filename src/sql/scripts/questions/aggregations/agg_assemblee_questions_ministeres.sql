-- ============================================================
-- VIEW : agg_assemblee_questions_ministeres
-- ============================================================
-- Questions écrites par ministère interrogé, sur une législature.
-- Un ministère est son intitulé exact : les portefeuilles fusionnent
-- et se séparent d'un gouvernement à l'autre, les dates disent sur
-- quelle période chaque intitulé a été interrogé.
--
-- Colonnes :
--   - legislature        : législature de l'archive (legislature_snapshot)
--   - ministere          : intitulé abrégé
--   - nb_questions       : questions écrites adressées à ce ministère
--   - nb_repondues       : avec une réponse publiée
--   - taux_reponse       : part répondue, en % à une décimale
--   - delai_median_jours : des questions répondues (null sans réponse)
--   - premiere_question, derniere_question : dates de dépôt
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_questions_ministeres AS
SELECT
    q.legislature_snapshot                                              AS legislature,
    btrim(q.ministere_abrege)                                           AS ministere,
    COUNT(*)::int                                                       AS nb_questions,
    (COUNT(q.date_reponse))::int                                        AS nb_repondues,
    ROUND(100.0 * COUNT(q.date_reponse) / COUNT(*), 1)::float8          AS taux_reponse,
    (percentile_cont(0.5) WITHIN GROUP (ORDER BY q.date_reponse - q.date_question))::int AS delai_median_jours,
    MIN(q.date_question)                                                AS premiere_question,
    MAX(q.date_question)                                                AS derniere_question
FROM questions q
WHERE q.type_question = 'QE' AND btrim(q.ministere_abrege) <> ''
GROUP BY 1, 2;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_questions_ministeres_uq ON agg_assemblee_questions_ministeres (legislature, ministere);
