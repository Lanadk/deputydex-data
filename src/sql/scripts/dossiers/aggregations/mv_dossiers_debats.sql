-- ============================================================
-- VIEW : mv_dossiers_debats
-- ============================================================
-- Les débats en séance (agg_debats) de chaque dossier législatif.
-- Une séance traite souvent plusieurs dossiers : le lien se fait
--   1. par les amendements discutés pendant le débat ;
--   2. sinon par le titre, comparé à ceux des dossiers inscrits à la
--      séance : le plus proche, si la moitié au moins de ses mots
--      s'y retrouve.
-- La seconde règle donne le même dossier que la première pour 99 % des
-- débats (2026-12-31). Les questions au Gouvernement n'ont pas de dossier.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_dossiers_debats AS
WITH par_amendement AS (
    SELECT DISTINCT d.debat_id, l.dossier_uid
    FROM debats_points p
             JOIN debats_points_amendements pa ON pa.point_id = p.id
             JOIN mv_amendements_liste l ON l.uid = pa.amendement_uid
             JOIN agg_debats d ON d.debat_id = p.compte_rendu_uid || '-' || COALESCE(p.valeur_pts_odj, '0')
    WHERE l.dossier_uid IS NOT NULL
),
     candidats AS (
         SELECT DISTINCT d.debat_id, d.titre, a.dossier_uid
         FROM agg_debats d
                  JOIN debats_comptes_rendus c ON c.uid = regexp_replace(d.debat_id, '-[^-]+$', '')
                  JOIN acte_reunion r ON r.reunion_ref = c.seance_uid
                  JOIN acte_legislatif a ON a.uid = r.acte_uid
         WHERE d.titre !~* '^(questions|rappels?) (au|orales)'
           AND d.debat_id NOT IN (SELECT debat_id FROM par_amendement)
     ),
     mots AS (
         SELECT c.debat_id, c.dossier_uid, m.mot,
                dp.titre ~* ('\m' || m.mot || '\M') AS commun
         FROM candidats c
                  JOIN dossier_parlementaire dp ON dp.uid = c.dossier_uid
                  CROSS JOIN LATERAL (SELECT DISTINCT mot
                                      FROM regexp_split_to_table(lower(c.titre), '[^[:alnum:]]+') AS mot) m
         -- Mots de liaison et de procédure : communs à tous les textes.
         WHERE length(m.mot) > 3
           AND m.mot NOT IN ('dans', 'pour', 'avec', 'leur', 'leurs', 'visant', 'relatif', 'relative',
                             'proposition', 'projet', 'résolution', 'gouvernement')
     ),
     proches AS (
         SELECT DISTINCT ON (debat_id) debat_id, dossier_uid, part
         FROM (SELECT debat_id, dossier_uid, AVG(commun::int) AS part FROM mots GROUP BY 1, 2) p
         ORDER BY debat_id, part DESC, dossier_uid
     )
SELECT dossier_uid::text AS dossier_uid, debat_id::text AS debat_id FROM par_amendement
UNION ALL
SELECT dossier_uid::text, debat_id::text FROM proches WHERE part >= 0.5;

CREATE UNIQUE INDEX IF NOT EXISTS mv_dossiers_debats_uq ON mv_dossiers_debats (dossier_uid, debat_id);
CREATE INDEX IF NOT EXISTS mv_dossiers_debats_debat_idx ON mv_dossiers_debats (debat_id);
