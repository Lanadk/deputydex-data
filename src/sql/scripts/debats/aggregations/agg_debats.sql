-- ============================================================
-- VIEW : agg_debats
-- ============================================================
-- Débats en séance publique : un débat = un point de premier niveau
-- de l'ordre du jour dans une séance.
--
-- Prises de parole des orateurs imprimés au compte rendu (députés,
-- ministres…), hors interruptions et hors présidence de séance.
-- Un débat sans aucune prise de parole n'a pas de ligne.
--
-- Colonnes :
--   - legislature       : législature de l'archive (legislature_snapshot)
--   - debat_id          : compte rendu + point de premier niveau
--                         ('0' hors point)
--   - jour              : date de la séance (heure de Paris)
--   - ordre             : position du débat dans la séance
--   - titre             : titre du point de premier niveau, NULL hors point
--   - prises_de_parole  : paragraphes prononcés
--   - orateurs          : orateurs identifiés distincts
--   - intervention_ids  : ces paragraphes, dans l'ordre de la séance
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_debats AS
WITH RECURSIVE racines AS (
    SELECT id, id AS racine_id, titre AS racine_titre
    FROM debats_points
    WHERE parent_id IS NULL
    UNION ALL
    SELECT p.id, r.racine_id, r.racine_titre
    FROM debats_points p
             JOIN racines r ON p.parent_id = r.id
)
SELECT c.legislature_snapshot                                      AS legislature,
       (c.uid || '-' || COALESCE(r.racine_id, '0'))::text          AS debat_id,
       (c.date_seance AT TIME ZONE 'Europe/Paris')::date           AS jour,
       COALESCE(MIN(i.ordre), 0)::int                              AS ordre,
       r.racine_titre::text                                        AS titre,
       COUNT(*)::int                                               AS prises_de_parole,
       COUNT(DISTINCT i.acteur_uid)::int                           AS orateurs,
       array_agg(i.id::text ORDER BY i.ordre, i.id)                AS intervention_ids
FROM debats_comptes_rendus c
         JOIN debats_interventions i ON i.compte_rendu_uid = c.uid
         LEFT JOIN racines r ON r.id = i.point_id
WHERE c.date_seance IS NOT NULL
  AND btrim(COALESCE(i.texte, '')) <> ''
  AND btrim(COALESCE(i.orateurs_libelle, '')) <> ''
  AND COALESCE(i.code_grammaire, '') NOT LIKE 'INTERRUPTION%'
  AND i.role_debat IS DISTINCT FROM 'president'
GROUP BY c.legislature_snapshot, c.uid, c.date_seance, r.racine_id, r.racine_titre;

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_uq ON agg_debats (legislature, debat_id);
CREATE INDEX IF NOT EXISTS agg_debats_jour_idx ON agg_debats (legislature, jour DESC, ordre);
