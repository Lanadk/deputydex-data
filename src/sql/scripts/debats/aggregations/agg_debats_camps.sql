-- ============================================================
-- VIEW : agg_debats_camps
-- ============================================================
-- agg_debats_orateurs réuni par camp (groupe politique,
-- « gouvernement », « autres »), sur les mêmes périmètres : un
-- débat, une séance, la législature.
--
-- Colonnes :
--   - legislature, scope_id, camp : voir agg_debats_orateurs
--   - nb_orateurs
--   - nb_prises_de_parole, nb_mots, nb_mots_chronometres
--   - temps_de_parole_secondes    : estimé ; NULL si rien n'a pu
--                                   être chronométré
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_debats_camps AS
SELECT legislature,
       scope_id,
       camp,
       COUNT(*)::int                      AS nb_orateurs,
       SUM(nb_prises_de_parole)::int      AS nb_prises_de_parole,
       SUM(nb_mots)::int                  AS nb_mots,
       SUM(nb_mots_chronometres)::int     AS nb_mots_chronometres,
       SUM(temps_de_parole_secondes)::int AS temps_de_parole_secondes
FROM agg_debats_orateurs
GROUP BY legislature, scope_id, camp;

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_camps_uq ON agg_debats_camps (legislature, scope_id, camp);
