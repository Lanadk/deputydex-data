-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : agg_deputes_debats
-- ============================================================
-- Débats où un député a pris la parole en séance publique : un
-- débat = un point de l'ordre du jour d'une séance, comme dans
-- agg_debats (même identifiant, même titre).
--
-- Mêmes prises de parole que mv_debats_presence_jour (tous les
-- orateurs du paragraphe), hors interruptions et hors présidence
-- de séance.
--
-- Colonnes :
--   - legislature       : législature de la séance, comme dans agg_debats
--   - acteur_uid        : député
--   - debat_id          : compte rendu + numéro du point de l'ordre du
--                         jour ('0' hors ordre du jour)
--   - jour              : date de la séance (heure de Paris)
--   - titre             : titre du débat, NULL hors ordre du jour
--   - prises_de_parole  : paragraphes prononcés
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_deputes_debats AS
WITH titres AS (
    SELECT DISTINCT ON (compte_rendu_uid, COALESCE(valeur_pts_odj, '0'))
           compte_rendu_uid, COALESCE(valeur_pts_odj, '0') AS point_odj, titre
    FROM debats_points
    WHERE parent_id IS NULL
      AND btrim(COALESCE(titre, '')) <> ''
    ORDER BY compte_rendu_uid, COALESCE(valeur_pts_odj, '0'),
             (code_grammaire = 'TITRE_TEXTE_DISCUSSION') IS TRUE DESC, ordre
),
     paroles AS (
         SELECT DISTINCT
             COALESCE(substring(c.seance_uid from '^RUANR5L([0-9]+)')::int, c.legislature_snapshot) AS legislature,
             o.acteur_uid,
             c.uid                                             AS compte_rendu_uid,
             (c.date_seance AT TIME ZONE 'Europe/Paris')::date AS jour,
             COALESCE(p.valeur_pts_odj, '0')                   AS point_odj,
             t.titre,
             i.id                                              AS intervention_id,
             i.ordre
         FROM debats_comptes_rendus c
                  JOIN debats_interventions i ON i.compte_rendu_uid = c.uid
                  JOIN debats_interventions_orateurs o ON o.intervention_id = i.id
                  LEFT JOIN debats_points p ON p.id = i.point_id
                  LEFT JOIN titres t ON t.compte_rendu_uid = c.uid AND t.point_odj = COALESCE(p.valeur_pts_odj, '0')
         WHERE o.acteur_uid IS NOT NULL
           AND c.date_seance IS NOT NULL
           -- Une archive peut contenir une séance d'une autre législature : elle n'est comptée
           -- que dans la sienne, et seulement si celle-ci est importée.
           AND COALESCE(substring(c.seance_uid from '^RUANR5L([0-9]+)')::int, c.legislature_snapshot)
               IN (SELECT legislature_snapshot FROM debats_comptes_rendus)
           -- [etape:paragraphes-du-depute]
           AND btrim(COALESCE(i.texte, '')) <> ''
           AND COALESCE(i.code_grammaire, '') NOT LIKE 'INTERRUPTION%'
           AND i.role_debat IS DISTINCT FROM 'president'
           -- role_debat n'est pas toujours renseigné : la présidence se reconnaît aussi au nom imprimé.
           AND COALESCE(i.orateurs_libelle, '') !~* '^(M\.|Mme) (le|la) présidente?\s*\.?$'
           -- [/etape:paragraphes-du-depute]
     )
SELECT legislature,
       acteur_uid,
       (compte_rendu_uid || '-' || point_odj)::text                     AS debat_id,
       jour,
       titre::text                                                      AS titre,
       COUNT(*)::int                                                    AS prises_de_parole
FROM paroles
GROUP BY legislature, acteur_uid, compte_rendu_uid, point_odj, jour, titre;

CREATE UNIQUE INDEX IF NOT EXISTS agg_deputes_debats_uq ON agg_deputes_debats (acteur_uid, legislature, debat_id);
