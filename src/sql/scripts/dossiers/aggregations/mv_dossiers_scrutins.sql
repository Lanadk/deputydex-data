-- ============================================================
-- VIEW : mv_dossiers_scrutins
-- ============================================================
-- Les scrutins de chaque dossier législatif, reliés dans cet ordre :
--   1. l'étape du dossier qui cite le scrutin (vote sur l'ensemble) ;
--   2. l'amendement mis aux voix, donc le dossier du texte amendé ;
--   3. sinon le titre du scrutin, s'il cite un texte d'un dossier
--      débattu ce jour-là (vote sur un article, motion).
-- La troisième règle retrouve le même dossier que les deux premières
-- pour 8 660 scrutins sur 8 661 (17e législature, 2026-12-31).
--
--   vote_final : le scrutin est cité par une étape du dossier.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_dossiers_scrutins AS
WITH par_etape AS (
    SELECT DISTINCT v.vote_ref AS scrutin_uid, a.dossier_uid
    FROM acte_vote v
             JOIN acte_legislatif a ON a.uid = v.acte_uid
             JOIN scrutins s ON s.uid = v.vote_ref
),
     par_amendement AS (
         SELECT sa.scrutin_uid, l.dossier_uid
         FROM scrutins_amendements sa
                  JOIN mv_amendements_liste l ON l.uid = sa.amendement_uid
         WHERE l.dossier_uid IS NOT NULL
           AND sa.scrutin_uid NOT IN (SELECT scrutin_uid FROM par_etape)
     ),
     dossiers_du_jour AS (
         SELECT DISTINCT (c.date_seance AT TIME ZONE 'Europe/Paris')::date AS jour, a.dossier_uid
         FROM acte_reunion r
                  JOIN acte_legislatif a ON a.uid = r.acte_uid
                  JOIN debats_comptes_rendus c ON c.seance_uid = r.reunion_ref
     ),
     -- Titres comparés sans ponctuation : le scrutin et le texte n'écrivent pas les mêmes apostrophes.
     titres AS (
         SELECT DISTINCT d.dossier_ref AS dossier_uid,
                         btrim(regexp_replace(lower(t.titre), '[^[:alnum:]]+', ' ', 'g')) AS titre
         FROM documents_parlementaires d
                  CROSS JOIN LATERAL (VALUES (d.titre_principal), (d.titre_principal_court)) AS t(titre)
         WHERE d.dossier_ref IS NOT NULL
           AND t.titre IS NOT NULL
     ),
     par_titre AS (
         SELECT s.uid::text AS scrutin_uid, MIN(j.dossier_uid) AS dossier_uid
         FROM scrutins s
                  JOIN dossiers_du_jour j ON j.jour = s.date_scrutin::date
                  JOIN titres t ON t.dossier_uid = j.dossier_uid
             -- Un titre court se retrouverait dans n'importe quel scrutin.
             AND length(t.titre) >= 25
             AND position(t.titre IN regexp_replace(lower(s.titre), '[^[:alnum:]]+', ' ', 'g')) > 0
         WHERE s.uid NOT IN (SELECT scrutin_uid FROM par_etape)
           AND s.uid NOT IN (SELECT scrutin_uid FROM par_amendement)
         GROUP BY s.uid
         -- Deux dossiers possibles : aucun lien plutôt qu'un lien au hasard.
         HAVING COUNT(DISTINCT j.dossier_uid) = 1
     )
SELECT dossier_uid::text AS dossier_uid, scrutin_uid::text AS scrutin_uid, TRUE AS vote_final FROM par_etape
UNION ALL
SELECT dossier_uid::text, scrutin_uid::text, FALSE FROM par_amendement
UNION ALL
SELECT dossier_uid::text, scrutin_uid::text, FALSE FROM par_titre;

CREATE UNIQUE INDEX IF NOT EXISTS mv_dossiers_scrutins_uq ON mv_dossiers_scrutins (dossier_uid, scrutin_uid);
CREATE INDEX IF NOT EXISTS mv_dossiers_scrutins_scrutin_idx ON mv_dossiers_scrutins (scrutin_uid);
