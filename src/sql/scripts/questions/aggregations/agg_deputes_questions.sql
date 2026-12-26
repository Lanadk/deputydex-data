-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_questions
-- ============================================================
-- Questions posées par un député sur une législature, par type.
-- Toutes les questions dont il est l'auteur déclaré comptent,
-- quelle que soit leur clôture (retrait, fin de mandat…), comme
-- dans le score d'activité (mv_deputes_score_valeurs).
--
-- Colonnes :
--   - legislature : législature de l'archive (legislature_snapshot)
--   - acteur_uid  : auteur de la question
--   - nb_questions, nb_qg (au Gouvernement), nb_qosd (orales sans
--     débat), nb_qe (écrites)
--   - nb_repondues : questions avec une réponse publiée
--
-- Un député sans question n'a pas de ligne.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_questions AS
SELECT
    q.legislature_snapshot                                   AS legislature,
    q.acteur_uid,
    -- [etape:questions-du-depute]
    COUNT(*)::int                                            AS nb_questions,
    (COUNT(*) FILTER (WHERE q.type_question = 'QG'))::int    AS nb_qg,
    (COUNT(*) FILTER (WHERE q.type_question = 'QOSD'))::int  AS nb_qosd,
    (COUNT(*) FILTER (WHERE q.type_question = 'QE'))::int    AS nb_qe,
    COUNT(q.date_reponse)::int                               AS nb_repondues
FROM questions q
GROUP BY 1, 2;
    -- [/etape:questions-du-depute]

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_questions_uq ON agg_deputes_questions (acteur_uid, legislature);