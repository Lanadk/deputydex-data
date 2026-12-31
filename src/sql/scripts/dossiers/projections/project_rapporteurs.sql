INSERT INTO acte_rapporteur_snapshot (
    acte_uid,
    acteur_uid,
    type_rapporteur,
    row_hash,
    legislature_snapshot
)
SELECT
    data->>'acte_uid',
    data->>'acteur_uid',
    data->>'type_rapporteur',
    md5(data::text),
    (data->>'legislature_snapshot')::integer
FROM (
    SELECT DISTINCT ON (data->>'acte_uid', data->>'acteur_uid') data
    FROM acte_rapporteur_raw
    ORDER BY data->>'acte_uid', data->>'acteur_uid', (data->>'legislature_snapshot')::int DESC, md5(data::text)
) dedup

-- Comme pour les dossiers et les actes : la legislature la plus recente gagne, quel que soit
-- l'ordre d'import (et qu'une legislature close soit reimportee ou non).
ON CONFLICT (acte_uid, acteur_uid) DO UPDATE
    SET
        type_rapporteur = EXCLUDED.type_rapporteur,
        row_hash = EXCLUDED.row_hash,
        legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE EXCLUDED.legislature_snapshot > acte_rapporteur_snapshot.legislature_snapshot;
