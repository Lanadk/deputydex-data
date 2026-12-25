-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_remuneration_mensuelle
-- ============================================================
-- Rémunération brute ESTIMÉE d'un député, mois par mois (somme des jours de
-- mv_deputes_remuneration_jour). Un mois partiel de mandat est proratisé.
--
-- Colonnes :
--   - depute_uid, legislature, mois (1er du mois)
--   - jours_mandat, jours_mois
--   - indemnite_base, indemnite_residence, indemnite_fonction, indemnites_speciales
--   - retenue_scrutins        : retenue art. 159 (votes solennels)
--   - brut                    : base + résidence + fonction + spéciales − retenue
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_remuneration_mensuelle AS
-- [etape:somme-du-mois]
SELECT j.depute_uid,
       j.legislature,
       date_trunc('month', j.jour)::date                AS mois,
       COUNT(*)::int                                     AS jours_mandat,
       MAX(j.jours_mois)                                 AS jours_mois,
       ROUND(SUM(j.indemnite_base), 2)                   AS indemnite_base,
       ROUND(SUM(j.indemnite_residence), 2)              AS indemnite_residence,
       ROUND(SUM(j.indemnite_fonction), 2)               AS indemnite_fonction,
       ROUND(SUM(j.indemnites_speciales), 2)             AS indemnites_speciales,
       ROUND(SUM(j.retenue_scrutins), 2)                 AS retenue_scrutins,
       ROUND(SUM(j.indemnite_base + j.indemnite_residence + j.indemnite_fonction
                     + j.indemnites_speciales - j.retenue_scrutins), 2) AS brut
FROM mv_deputes_remuneration_jour j
GROUP BY j.depute_uid, j.legislature, date_trunc('month', j.jour);
-- [/etape:somme-du-mois]

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_remuneration_mensuelle_uq
    ON agg_deputes_remuneration_mensuelle (depute_uid, legislature, mois);
