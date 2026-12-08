-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_remuneration_sessions
-- ============================================================
-- Retenues pour participation insuffisante aux scrutins solennels (art. 159),
-- session par session, sur l'ensemble des députés (agg_deputes_remuneration_sessions).
--
-- Colonnes :
--   - legislature, session_debut, session_libelle, session_en_cours
--   - scrutins_solennels           : scrutins solennels de la session (le plus grand nombre vu par un député)
--   - nb_deputes                   : députés en mandat pendant la session
--   - nb_deputes_retenue_tiers     : retenue d'un tiers (participation sous les 2/3)
--   - nb_deputes_retenue_deux_tiers: retenue de deux tiers (participation sous la moitié)
--   - taux_participation_moyen     : moyenne des taux individuels, en %
--   - retenues_total               : montant total retenu sur la session, en euros
--
-- Session en cours : les nombres de députés par palier sont provisoires et
-- retenues_total vaut 0 (retenue déduite seulement en fin de session).
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_remuneration_sessions AS
SELECT s.legislature,
       s.session_debut,
       s.session_libelle,
       BOOL_OR(s.session_en_cours)                                                AS session_en_cours,
       MAX(s.scrutins_solennels)::int                                             AS scrutins_solennels,
       COUNT(*)::int                                                              AS nb_deputes,
       COUNT(*) FILTER (WHERE s.fraction_retenue > 0 AND s.fraction_retenue < 0.5)::int AS nb_deputes_retenue_tiers,
       COUNT(*) FILTER (WHERE s.fraction_retenue >= 0.5)::int                     AS nb_deputes_retenue_deux_tiers,
       ROUND(AVG(s.taux_participation), 1)                                        AS taux_participation_moyen,
       ROUND(SUM(s.retenue_scrutins), 2)                                          AS retenues_total
FROM agg_deputes_remuneration_sessions s
GROUP BY s.legislature, s.session_debut, s.session_libelle;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_remuneration_sessions_uq
    ON agg_assemblee_remuneration_sessions (legislature, session_debut);
