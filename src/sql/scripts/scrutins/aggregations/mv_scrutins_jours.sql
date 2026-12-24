-- OK VALIDE (2026-12-08, fixtures presence.it.spec.ts + invariants sur la base + recoupement site AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : mv_scrutins_jours
-- ============================================================
-- Nombre de scrutins publics par jour : dénominateur de la
-- participation aux scrutins d'un député sur ses jours de mandat
-- (voir mv_deputes_presence_jour, domaine presence).
--
-- Motions de censure (type_scrutin_code = 'MOC') à part : seuls les
-- votes « pour » sont enregistrés (art. 49 de la Constitution) ; ne
-- pas la voter n'est pas une absence. Elles ne comptent ni dans
-- scrutins ni pour rendre une séance observable. Un jour où l'on n'a
-- voté que des censures garde sa ligne (une séance s'est tenue), avec
-- scrutins = 0.
--
-- Colonnes :
--   - legislature     : législature (legislature_snapshot)
--   - jour            : date du scrutin
--   - scrutins        : scrutins publics ce jour-là, hors motions de censure
--   - motions_censure : motions de censure votées ce jour-là
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_scrutins_jours AS
SELECT
    s.legislature_snapshot                                              AS legislature,
    s.date_scrutin                                                      AS jour,
    -- [etape:scrutins-hors-censure]
    COUNT(*) FILTER (WHERE s.type_scrutin_code IS DISTINCT FROM 'MOC')::int AS scrutins,
    COUNT(*) FILTER (WHERE s.type_scrutin_code = 'MOC')::int            AS motions_censure
    -- [/etape:scrutins-hors-censure]
FROM scrutins s
WHERE s.date_scrutin IS NOT NULL
GROUP BY 1, 2;

CREATE UNIQUE INDEX IF NOT EXISTS mv_scrutins_jours_uq ON mv_scrutins_jours (legislature, jour);
