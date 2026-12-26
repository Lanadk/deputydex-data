-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_questions_reponses
-- ============================================================
-- Réponses aux questions écrites d'une législature. Les autres types
-- sont posés en séance : leur réponse n'est pas un délai à mesurer.
--
-- Colonnes :
--   - legislature        : législature de l'archive (legislature_snapshot)
--   - date_reference     : dernière date connue des questions de la
--     législature (dépôt ou réponse) ; les attentes se mesurent à cette
--     date, pas au jour du calcul
--   - nb_qe              : questions écrites
--   - nb_repondues       : avec une réponse publiée
--   - nb_en_attente      : sans réponse ni clôture
--   - nb_closes          : closes sans réponse (retrait, fin de mandat…)
--   - nb_attente_2_mois  : en attente, déposées depuis plus de 2 mois
--   - delai_median_jours : des questions répondues (null sans réponse)
--   - nb_delai_1_mois, nb_delai_2_mois, nb_delai_4_mois,
--     nb_delai_6_mois, nb_delai_12_mois, nb_delai_plus : questions
--     répondues par tranche de délai, chaque tranche commençant après
--     la précédente
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_questions_reponses AS
-- [etape:date-de-reference]
WITH reference AS (
    SELECT legislature_snapshot AS legislature,
           GREATEST(MAX(date_question), MAX(date_reponse)) AS date_reference
    FROM questions
    GROUP BY 1
)
-- [/etape:date-de-reference]
SELECT
    r.legislature,
    r.date_reference,
    -- [etape:etat-des-questions]
    COUNT(*)::int                                                                   AS nb_qe,
    (COUNT(*) FILTER (WHERE q.date_reponse IS NOT NULL))::int                       AS nb_repondues,
    (COUNT(*) FILTER (WHERE q.date_reponse IS NULL AND q.code_cloture IS NULL))::int     AS nb_en_attente,
    (COUNT(*) FILTER (WHERE q.date_reponse IS NULL AND q.code_cloture IS NOT NULL))::int AS nb_closes,
    (COUNT(*) FILTER (WHERE q.date_reponse IS NULL AND q.code_cloture IS NULL
        AND q.date_question + INTERVAL '2 months' < r.date_reference))::int         AS nb_attente_2_mois,
    -- [/etape:etat-des-questions]
    -- [etape:delais-de-reponse]
    (percentile_cont(0.5) WITHIN GROUP (ORDER BY q.date_reponse - q.date_question))::int AS delai_median_jours,
    (COUNT(*) FILTER (WHERE q.date_reponse <= q.date_question + INTERVAL '1 month'))::int AS nb_delai_1_mois,
    (COUNT(*) FILTER (WHERE q.date_reponse >  q.date_question + INTERVAL '1 month'
                        AND q.date_reponse <= q.date_question + INTERVAL '2 months'))::int AS nb_delai_2_mois,
    (COUNT(*) FILTER (WHERE q.date_reponse >  q.date_question + INTERVAL '2 months'
                        AND q.date_reponse <= q.date_question + INTERVAL '4 months'))::int AS nb_delai_4_mois,
    (COUNT(*) FILTER (WHERE q.date_reponse >  q.date_question + INTERVAL '4 months'
                        AND q.date_reponse <= q.date_question + INTERVAL '6 months'))::int AS nb_delai_6_mois,
    (COUNT(*) FILTER (WHERE q.date_reponse >  q.date_question + INTERVAL '6 months'
                        AND q.date_reponse <= q.date_question + INTERVAL '12 months'))::int AS nb_delai_12_mois,
    (COUNT(*) FILTER (WHERE q.date_reponse >  q.date_question + INTERVAL '12 months'))::int AS nb_delai_plus
    -- [/etape:delais-de-reponse]
FROM questions q
JOIN reference r ON r.legislature = q.legislature_snapshot
WHERE q.type_question = 'QE'
GROUP BY 1, 2;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_questions_reponses_uq ON agg_assemblee_questions_reponses (legislature);
