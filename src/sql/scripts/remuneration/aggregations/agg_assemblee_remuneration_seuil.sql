-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_assemblee_remuneration_seuil
-- ============================================================
-- Répartition des députés autour du seuil des 2/3 de l'art. 159, session par
-- session : écart, en nombre de votes, entre sa participation aux scrutins
-- solennels et le nombre de votes qui évite la retenue (2/3 des votes de la
-- session tenus pendant son mandat, arrondi au-dessus).
--   écart ≥ 0 : pas de retenue (0 = pile au seuil) ; écart < 0 : retenue.
--
-- Périmètre : sessions terminées (une session en cours n'a pas fini de
-- compter) et d'au moins 10 votes solennels pour le député (en dessous, un
-- vote pèse plus de 10 points). Écart borné à -6 / +6 (classes « ≤ -6 » et
-- « ≥ +6 »).
--
-- Colonnes :
--   - legislature
--   - ecart               : -6 à +6 (bornes = « ou moins » / « ou plus »)
--   - nb_cas              : députés × sessions dans cette classe
--   - nb_cas_legislature  : députés × sessions retenus sur la législature
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_assemblee_remuneration_seuil AS
WITH cas AS (
    SELECT s.legislature,
           GREATEST(LEAST(
               s.participations - CEIL((s.scrutins_solennels - s.non_votes_statutaires) * 2.0 / 3)::int,
               6), -6) AS ecart
    FROM mv_deputes_scrutins_solennels_sessions s
    WHERE NOT s.session_en_cours
      AND s.scrutins_solennels - s.non_votes_statutaires >= 10
)
SELECT c.legislature,
       c.ecart,
       COUNT(*)::int                                                AS nb_cas,
       (SUM(COUNT(*)) OVER (PARTITION BY c.legislature))::int       AS nb_cas_legislature
FROM cas c
GROUP BY c.legislature, c.ecart;

CREATE UNIQUE INDEX IF NOT EXISTS agg_assemblee_remuneration_seuil_uq
    ON agg_assemblee_remuneration_seuil (legislature, ecart);
