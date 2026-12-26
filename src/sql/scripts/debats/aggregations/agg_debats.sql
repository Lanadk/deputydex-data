-- OK VALIDE (2026-12-26, fixtures + invariants + recoupement AN, voir aggregat/VALIDATION.md)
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
--   - legislature         : législature de la séance, d'après son identifiant
--                           (sinon celle de l'archive)
--   - debat_id            : compte rendu + numéro du point de l'ordre du
--                           jour ('0' hors ordre du jour)
--   - jour                : date de la séance (heure de Paris)
--   - ordre               : position du débat dans la séance
--   - titre               : titre du débat, NULL hors ordre du jour
--   - prises_de_parole    : paragraphes prononcés, au sens de la source (un
--                           bloc de parole, retours à la ligne compris)
--   - orateurs            : orateurs identifiés distincts
--   - principaux_orateurs : les cinq qui ont le plus de paragraphes
--   - intervention_ids    : ces paragraphes, dans l'ordre de la séance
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
),
     paragraphes AS (
         SELECT COALESCE(substring(c.seance_uid from '^RUANR5L([0-9]+)')::int, c.legislature_snapshot) AS legislature,
                c.uid                                             AS compte_rendu_uid,
                (c.date_seance AT TIME ZONE 'Europe/Paris')::date AS jour,
                COALESCE(p.valeur_pts_odj, '0')                   AS point_odj,
                i.id,
                i.ordre,
                i.acteur_uid
         FROM debats_comptes_rendus c
                  JOIN debats_interventions i ON i.compte_rendu_uid = c.uid
                  LEFT JOIN debats_points p ON p.id = i.point_id
         WHERE c.date_seance IS NOT NULL
           -- [etape:seance-de-la-legislature]
           -- Une archive peut contenir une séance d'une autre législature : elle n'est comptée
           -- que dans la sienne, et seulement si celle-ci est importée.
           AND COALESCE(substring(c.seance_uid from '^RUANR5L([0-9]+)')::int, c.legislature_snapshot)
               IN (SELECT legislature_snapshot FROM debats_comptes_rendus)
           -- [/etape:seance-de-la-legislature]
           -- [etape:paragraphes-retenus]
           AND btrim(COALESCE(i.texte, '')) <> ''
           AND btrim(COALESCE(i.orateurs_libelle, '')) <> ''
           AND COALESCE(i.code_grammaire, '') NOT LIKE 'INTERRUPTION%'
           AND i.role_debat IS DISTINCT FROM 'president'
           -- role_debat n'est pas toujours renseigné : la présidence se reconnaît aussi au nom imprimé.
           AND COALESCE(i.orateurs_libelle, '') !~* '^(M\.|Mme) (le|la) présidente?\s*\.?$'
           -- [/etape:paragraphes-retenus]
     ),
     principaux AS (
         SELECT compte_rendu_uid,
                point_odj,
                (array_agg(acteur_uid ORDER BY nb DESC, acteur_uid))[1:5] AS uids
         FROM (SELECT compte_rendu_uid, point_odj, acteur_uid, COUNT(*) AS nb
               FROM paragraphes
               WHERE acteur_uid IS NOT NULL
               GROUP BY 1, 2, 3) par_orateur
         GROUP BY 1, 2
     )
SELECT d.legislature,
       (d.compte_rendu_uid || '-' || d.point_odj)::text AS debat_id,
       d.jour,
       COALESCE(MIN(d.ordre), 0)::int                   AS ordre,
       t.titre::text                                    AS titre,
       COUNT(*)::int                                    AS prises_de_parole,
       COUNT(DISTINCT d.acteur_uid)::int                AS orateurs,
       COALESCE(o.uids, '{}')::text[]                   AS principaux_orateurs,
       array_agg(d.id::text ORDER BY d.ordre, d.id)     AS intervention_ids
FROM paragraphes d
         LEFT JOIN titres t ON t.compte_rendu_uid = d.compte_rendu_uid AND t.point_odj = d.point_odj
         LEFT JOIN principaux o ON o.compte_rendu_uid = d.compte_rendu_uid AND o.point_odj = d.point_odj
GROUP BY d.legislature, d.compte_rendu_uid, d.jour, d.point_odj, t.titre, o.uids;

CREATE UNIQUE INDEX IF NOT EXISTS agg_debats_uq ON agg_debats (legislature, debat_id);
CREATE INDEX IF NOT EXISTS agg_debats_jour_idx ON agg_debats (legislature, jour DESC, ordre);
