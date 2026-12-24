-- ============================================================
-- VIEW : agg_groupes_amendements_cosignatures
-- ============================================================
-- Co-signatures d'un groupe à l'autre : parmi les amendements déposés
-- par les député·es d'un groupe, combien sont co-signés par au moins un
-- membre d'un autre groupe (groupe du co-signataire à la date du dépôt).
-- Mêmes amendements que agg_groupes_amendements.
--
-- Colonnes :
--   - legislature
--   - groupe_uid              : groupe de l'auteur
--   - cosignataire_groupe_uid : groupe co-signataire
--   - nb_amendements          : amendements de groupe_uid co-signés par lui
--   - part                    : en % des amendements de groupe_uid
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS agg_groupes_amendements_cosignatures AS
WITH deposes AS (
    SELECT uid, legislature_snapshot AS legislature, groupe_politique_ref AS groupe_uid, date_depot
    FROM amendements
    WHERE type_auteur = 'Député'
      AND groupe_politique_ref IS NOT NULL
      AND etat_libelle IS DISTINCT FROM 'effacé'
),
     totaux AS (
         SELECT legislature, groupe_uid, COUNT(*) AS total FROM deposes GROUP BY 1, 2
     ),
     croisees AS (
         SELECT d.legislature,
                d.groupe_uid,
                m.organe_uid          AS cosignataire_groupe_uid,
                COUNT(DISTINCT d.uid) AS nb
         FROM deposes d
                  JOIN amendements_co_auteurs c ON c.amendement_uid = d.uid
                  JOIN mandats m
                       ON m.acteur_uid = c.acteur_uid
                           AND m.type_organe = 'GP'
                           AND m.legislature = d.legislature
                           AND d.date_depot BETWEEN m.date_debut AND COALESCE(m.date_fin, d.date_depot)
         WHERE m.organe_uid <> d.groupe_uid
         GROUP BY 1, 2, 3
     )
SELECT c.legislature,
       c.groupe_uid,
       c.cosignataire_groupe_uid,
       c.nb::int                                  AS nb_amendements,
       ROUND(100.0 * c.nb / t.total, 1)::float8   AS part
FROM croisees c
         JOIN totaux t USING (legislature, groupe_uid);

CREATE UNIQUE INDEX IF NOT EXISTS agg_groupes_amendements_cosignatures_uq
    ON agg_groupes_amendements_cosignatures (legislature, groupe_uid, cosignataire_groupe_uid);
