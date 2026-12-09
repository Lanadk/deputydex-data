-- OK VALIDE (2026-12-09, fixtures couverture-positions.it.spec.ts + invariants sur la base, voir aggregat/VALIDATION.md)

-- ============================================================
-- VIEW : agg_groupes_stats_votes_positions_politiques
-- ============================================================
-- Répartition des votes de chaque groupe entre pour, contre et abstention
--
-- En d'autres termes :
--   dans ce groupe, sur l'ensemble des votes (pour + contre + abstention),
--   X % sont des votes pour, Y % contre, Z % des abstentions.
--   L'abstention est un vote mais pas un suffrage exprimé : la part
--   pour + contre vaut le taux d'expression des votes.
--
-- Logique :
--   - Votes individuels des députés (votes_deputes), délégations
--     comprises, rangés sous le groupe publié pour le vote
--   - Positions retenues : pour, contre, abstention (non-votants exclus)
--   - Scrutins publics de l'Assemblée seulement (SPO, SPS) : motions de
--     censure (MOC, où seuls les « pour » sont publiés) et Congrès (SSG)
--     exclus
--
-- Colonnes :
--   - groupe_id     : identifiant technique du groupe
--   - libelle       : nom du groupe (référentiel)
--   - code          : code court du groupe
--   - legislature   : législature du groupe
--   - position      : pour, contre ou abstention
--   - nb_votes      : nombre de votes pour cette position
--   - total_votes   : total des votes (pour + contre + abstention) du groupe
--   - pourcentage   : part (%) de cette position dans les votes du groupe
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_stats_votes_positions_politiques AS
SELECT vd.groupe_id,
       rg.libelle,
       rg.code,
       vd.groupe_legislature AS legislature,
       vd.position,
       COUNT(*)              AS nb_votes,
       SUM(COUNT(*)) OVER (
           PARTITION BY vd.groupe_id, vd.groupe_legislature
           )                 AS total_votes,
       ROUND(
               COUNT(*)::numeric * 100
                   / SUM(COUNT(*)) OVER (
                   PARTITION BY vd.groupe_id, vd.groupe_legislature
                   ),
               2
       )                     AS pourcentage
FROM votes_deputes vd
         JOIN scrutins s
              ON s.uid = vd.scrutin_uid
         LEFT JOIN ref_groupes rg
                   ON rg.groupe_id = vd.groupe_id
                       AND rg.groupe_legislature = vd.groupe_legislature
WHERE vd.groupe_id IS NOT NULL
  AND vd.position IN ('pour', 'contre', 'abstention')
  AND s.type_scrutin_code IN ('SPO', 'SPS')
GROUP BY vd.groupe_id,
         rg.libelle,
         rg.code,
         vd.groupe_legislature,
         vd.position;

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_stats_votes_positions_politiques_uq ON agg_groupes_stats_votes_positions_politiques (groupe_id, legislature, position);
