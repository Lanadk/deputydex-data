-- ============================================================
-- VIEW : agg_debats
-- ============================================================
-- Débats en séance publique : un débat = un point de l'ordre du
-- jour d'une séance (un texte et tous ses articles, par exemple).
-- Son titre est celui du texte discuté, sinon le premier
-- intertitre du point.
--
-- Prises de parole des orateurs imprimés au compte rendu (députés,
-- ministres…), hors interruptions et hors présidence de séance.
-- Un débat sans aucune prise de parole n'a pas de ligne.
--
-- Colonnes :
--   - legislature       : législature de l'archive (legislature_snapshot)
--   - debat_id          : compte rendu + numéro du point de l'ordre du
--                         jour ('0' hors ordre du jour)
--   - jour              : date de la séance (heure de Paris)
--   - ordre             : position du débat dans la séance
--   - titre             : titre du débat, NULL hors ordre du jour
--   - prises_de_parole  : paragraphes prononcés
--   - orateurs          : orateurs identifiés distincts
--   - intervention_ids  : ces paragraphes, dans l'ordre de la séance
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_debats AS
WITH titres AS (
    SELECT DISTINCT ON (compte_rendu_uid, COALESCE(valeur_pts_odj, '0'))
           compte_rendu_uid, COALESCE(valeur_pts_odj, '0') AS point_odj, titre
    FROM debats_points
    WHERE parent_id IS NULL
      AND btrim(COALESCE(titre, '')) <> ''
    ORDER BY compte_rendu_uid, COALESCE(valeur_pts_odj, '0'),
             (code_grammaire = 'TITRE_TEXTE_DISCUSSION') IS TRUE DESC, ordre
)
SELECT c.legislature_snapshot                                      AS legislature,
       (c.uid || '-' || COALESCE(p.valeur_pts_odj, '0'))::text     AS debat_id,
       (c.date_seance AT TIME ZONE 'Europe/Paris')::date           AS jour,
       COALESCE(MIN(i.ordre), 0)::int                              AS ordre,
       t.titre::text                                               AS titre,
       COUNT(*)::int                                               AS prises_de_parole,
       COUNT(DISTINCT i.acteur_uid)::int                           AS orateurs,
       array_agg(i.id::text ORDER BY i.ordre, i.id)                AS intervention_ids
FROM debats_comptes_rendus c
         JOIN debats_interventions i ON i.compte_rendu_uid = c.uid
         LEFT JOIN debats_points p ON p.id = i.point_id
         LEFT JOIN titres t ON t.compte_rendu_uid = c.uid AND t.point_odj = COALESCE(p.valeur_pts_odj, '0')
WHERE c.date_seance IS NOT NULL
  AND btrim(COALESCE(i.texte, '')) <> ''
  AND btrim(COALESCE(i.orateurs_libelle, '')) <> ''
  AND COALESCE(i.code_grammaire, '') NOT LIKE 'INTERRUPTION%'
  AND i.role_debat IS DISTINCT FROM 'president'
  -- role_debat n'est pas toujours renseigné : la présidence se reconnaît aussi au nom imprimé.
  AND COALESCE(i.orateurs_libelle, '') !~* '^(M\.|Mme) (le|la) présidente?\s*\.?$'
GROUP BY c.legislature_snapshot, c.uid, c.date_seance, COALESCE(p.valeur_pts_odj, '0'), t.titre;

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_uq ON agg_debats (legislature, debat_id);
CREATE INDEX IF NOT EXISTS agg_debats_jour_idx ON agg_debats (legislature, jour DESC, ordre);
