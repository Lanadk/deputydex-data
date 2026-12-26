-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_questions_themes
-- ============================================================
-- Thèmes des questions d'un député sur une législature, tous types
-- confondus. Le thème est la rubrique attribuée par l'Assemblée :
-- contrairement au ministère interrogé, dont le libellé change à
-- chaque gouvernement, elle se compare sur toute la législature.
--
-- Colonnes :
--   - legislature  : législature de l'archive (legislature_snapshot)
--   - acteur_uid   : auteur de la question
--   - theme        : rubrique
--   - nb_questions : questions du député sur ce thème
--   - rang         : 1 = thème le plus interrogé ; ex æquo départagés
--     par ordre alphabétique
--
-- Les questions sans rubrique (quelques QG) n'ont pas de thème :
-- elles comptent dans agg_deputes_questions seulement.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_questions_themes AS
SELECT
    q.legislature_snapshot  AS legislature,
    q.acteur_uid,
    btrim(q.rubrique)       AS theme,
    COUNT(*)::int           AS nb_questions,
    (ROW_NUMBER() OVER (
        PARTITION BY q.legislature_snapshot, q.acteur_uid
        ORDER BY COUNT(*) DESC, btrim(q.rubrique)
    ))::int                 AS rang
FROM questions q
WHERE btrim(q.rubrique) <> ''
GROUP BY 1, 2, 3;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_questions_themes_uq ON agg_deputes_questions_themes (acteur_uid, legislature, theme);