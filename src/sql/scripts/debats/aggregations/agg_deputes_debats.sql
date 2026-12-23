-- ============================================================
-- VIEW : agg_deputes_debats
-- ============================================================
-- Débats où un député a pris la parole en séance publique : un
-- débat = un point de premier niveau de l'ordre du jour dans une
-- séance.
--
-- Mêmes prises de parole que mv_debats_presence_jour (tous les
-- orateurs du paragraphe), hors interruptions et hors présidence
-- de séance.
--
-- Colonnes :
--   - legislature       : législature de l'archive (legislature_snapshot)
--   - acteur_uid        : député
--   - debat_id          : compte rendu + point de premier niveau
--                         ('0' hors point)
--   - jour              : date de la séance (heure de Paris)
--   - titre             : titre du point de premier niveau, NULL hors point
--   - prises_de_parole  : paragraphes prononcés
--   - intervention_ids  : ces paragraphes, dans l'ordre de la séance
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_debats AS
WITH RECURSIVE racines AS (
    SELECT id, id AS racine_id, titre AS racine_titre
    FROM debats_points
    WHERE parent_id IS NULL
    UNION ALL
    SELECT p.id, r.racine_id, r.racine_titre
    FROM debats_points p
             JOIN racines r ON p.parent_id = r.id
),
     paroles AS (
         SELECT DISTINCT
             c.legislature_snapshot                            AS legislature,
             o.acteur_uid,
             c.uid                                             AS compte_rendu_uid,
             (c.date_seance AT TIME ZONE 'Europe/Paris')::date AS jour,
             r.racine_id,
             r.racine_titre,
             i.id                                              AS intervention_id,
             i.ordre
         FROM debats_comptes_rendus c
                  JOIN debats_interventions i ON i.compte_rendu_uid = c.uid
                  JOIN debats_interventions_orateurs o ON o.intervention_id = i.id
                  LEFT JOIN racines r ON r.id = i.point_id
         WHERE o.acteur_uid IS NOT NULL
           AND c.date_seance IS NOT NULL
           AND btrim(COALESCE(i.texte, '')) <> ''
           AND COALESCE(i.code_grammaire, '') NOT LIKE 'INTERRUPTION%'
           AND i.role_debat IS DISTINCT FROM 'president'
     )
SELECT legislature,
       acteur_uid,
       (compte_rendu_uid || '-' || COALESCE(racine_id, '0'))::text  AS debat_id,
       jour,
       racine_titre::text                                          AS titre,
       COUNT(*)::int                                               AS prises_de_parole,
       array_agg(intervention_id::text ORDER BY ordre, intervention_id) AS intervention_ids
FROM paroles
GROUP BY legislature, acteur_uid, compte_rendu_uid, racine_id, jour, racine_titre;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_debats_uq ON agg_deputes_debats (acteur_uid, legislature, debat_id);
