-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_debats_camps
-- ============================================================
-- agg_debats_orateurs réuni par camp (groupe politique,
-- « gouvernement », « autres »), sur les mêmes périmètres : un
-- débat, une séance, la législature, un type de débat.
--
-- Colonnes :
--   - legislature, scope_id, camp : voir agg_debats_orateurs
--   - nb_orateurs
--   - nb_prises_de_parole, nb_mots
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_debats_camps AS
-- [etape:totaux-par-camp]
SELECT legislature,
       scope_id,
       camp,
       COUNT(*)::int                      AS nb_orateurs,
       SUM(nb_prises_de_parole)::int      AS nb_prises_de_parole,
       SUM(nb_mots)::int                  AS nb_mots
FROM agg_debats_orateurs
GROUP BY legislature, scope_id, camp;
-- [/etape:totaux-par-camp]

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_camps_uq ON agg_debats_camps (legislature, scope_id, camp);
