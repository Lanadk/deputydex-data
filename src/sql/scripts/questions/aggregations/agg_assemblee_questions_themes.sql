-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_questions_themes
-- ============================================================
-- Thèmes des questions de l'ensemble des députés sur une
-- législature, tous types confondus (rubrique de l'Assemblée).
--
-- Colonnes :
--   - legislature  : législature de l'archive (legislature_snapshot)
--   - theme        : rubrique
--   - nb_questions : questions sur ce thème
--   - nb_qg, nb_qosd, nb_qe : dont au Gouvernement, orales sans débat, écrites
--   - rang         : 1 = thème le plus interrogé ; ex æquo départagés
--     par ordre alphabétique
--
-- Les questions sans rubrique n'ont pas de thème : elles comptent
-- dans agg_assemblee_questions seulement.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_questions_themes AS
SELECT
    q.legislature_snapshot  AS legislature,
    -- [etape:compte-par-theme]
    btrim(q.rubrique)       AS theme,
    COUNT(*)::int           AS nb_questions,
    COUNT(*) FILTER (WHERE q.type_question = 'QG')::int   AS nb_qg,
    COUNT(*) FILTER (WHERE q.type_question = 'QOSD')::int AS nb_qosd,
    COUNT(*) FILTER (WHERE q.type_question = 'QE')::int   AS nb_qe,
    (ROW_NUMBER() OVER (
        PARTITION BY q.legislature_snapshot
        ORDER BY COUNT(*) DESC, btrim(q.rubrique)
    ))::int                 AS rang
    -- [/etape:compte-par-theme]
FROM questions q
-- [etape:questions-avec-rubrique]
WHERE btrim(q.rubrique) <> ''
-- [/etape:questions-avec-rubrique]
GROUP BY 1, 2;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_questions_themes_uq ON agg_assemblee_questions_themes (legislature, theme);