-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_questions
-- ============================================================
-- Questions posées par l'ensemble des députés sur une législature,
-- par type. Mêmes questions que agg_deputes_questions.
--
-- Colonnes :
--   - legislature : législature de l'archive (legislature_snapshot)
--   - nb_questions, nb_qg (au Gouvernement), nb_qosd (orales sans
--     débat), nb_qe (écrites)
--   - nb_auteurs  : députés auteurs d'au moins une question
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_questions AS
SELECT
    q.legislature_snapshot                                   AS legislature,
    -- [etape:questions-par-type]
    COUNT(*)::int                                            AS nb_questions,
    (COUNT(*) FILTER (WHERE q.type_question = 'QG'))::int    AS nb_qg,
    (COUNT(*) FILTER (WHERE q.type_question = 'QOSD'))::int  AS nb_qosd,
    (COUNT(*) FILTER (WHERE q.type_question = 'QE'))::int    AS nb_qe,
    COUNT(DISTINCT q.acteur_uid)::int                        AS nb_auteurs
FROM questions q
GROUP BY 1;
    -- [/etape:questions-par-type]

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_questions_uq ON agg_assemblee_questions (legislature);