-- OK VALIDE (2026-12-26, fixtures + invariants sur la base, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : mv_scrutins_groupes_positions
-- ============================================================
-- La position de chaque groupe sur chaque scrutin, recalculée depuis
-- ses décomptes (scrutins_groupes_agregats, délégations comprises).
-- Source unique pour ce qui compare un vote à celui du groupe :
-- fidélité et votes rebelles (agg_deputes_stats_votes,
-- agg_deputes_tendances_recentes), badges des députés, calendrier, et
-- les écrans du front (votes récents, fiche scrutin).
--
-- Le champ publié scrutins_groupes.position_majoritaire n'est pas lu :
-- il vaut « pour » quand aucun membre n'a voté et contredit parfois le
-- décompte (voir aggregat/VALIDATION.md, fiche proximité).
--
-- Colonnes :
--   - scrutin_uid, groupe_id, legislature
--   - votants            : pour + contre + abstentions du groupe
--   - position           : la plus fréquente de ces trois ; NULL si
--                          aucun vote exprimé ou égalité
--   - position_reference : la position à laquelle on compare le vote d'un
--                          membre (fidélité, rébellion). NULL, donc pas de
--                          comparaison : scrutin autre qu'ordinaire ou
--                          solennel (censure, Congrès), moins de 5
--                          votants, non-inscrits (pas une ligne de groupe),
--                          égalité. Mêmes règles que la cohésion.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_scrutins_groupes_positions AS
WITH decomptes AS (
    SELECT a.scrutin_uid,
           a.groupe_id,
           a.legislature_snapshot      AS legislature,
           s.type_scrutin_code,
           COALESCE(a.pour, 0)         AS pour,
           COALESCE(a.contre, 0)       AS contre,
           COALESCE(a.abstentions, 0)  AS abstentions
    FROM scrutins_groupes_agregats a
             JOIN scrutins s ON s.uid = a.scrutin_uid
),
     positions AS (
         SELECT scrutin_uid,
                groupe_id,
                legislature,
                type_scrutin_code,
                pour + contre + abstentions AS votants,
                CASE
                    WHEN pour > GREATEST(contre, abstentions) THEN 'pour'
                    WHEN contre > GREATEST(pour, abstentions) THEN 'contre'
                    WHEN abstentions > GREATEST(pour, contre) THEN 'abstention'
                    END                     AS position
         FROM decomptes
     )
SELECT p.scrutin_uid,
       p.groupe_id,
       p.legislature,
       p.votants::int AS votants,
       p.position,
       CASE
           WHEN p.type_scrutin_code IN ('SPO', 'SPS')
               AND p.votants >= 5
               AND NOT EXISTS (SELECT 1
                               FROM ref_groupes rg
                               WHERE rg.groupe_id = p.groupe_id
                                 AND rg.code LIKE 'NI%')
               THEN p.position
           END        AS position_reference
FROM positions p;

CREATE UNIQUE INDEX IF NOT EXISTS mv_scrutins_groupes_positions_uq
    ON mv_scrutins_groupes_positions (scrutin_uid, groupe_id);
