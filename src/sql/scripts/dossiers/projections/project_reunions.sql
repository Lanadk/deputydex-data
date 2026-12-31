INSERT INTO acte_reunion_snapshot (
    acte_uid,
    reunion_ref,
    odj_ref,
    row_hash,
    legislature_snapshot
)
SELECT
    data->>'acte_uid',
    data->>'reunion_ref',
    data->>'odj_ref',
    md5(data::text),
    (data->>'legislature_snapshot')::integer
FROM (
    SELECT DISTINCT ON (data->>'acte_uid') data
    FROM acte_reunion_raw
    ORDER BY data->>'acte_uid', (data->>'legislature_snapshot')::int DESC, md5(data::text)
) dedup

-- Comme pour les dossiers et les actes : la legislature la plus recente gagne, quel que soit
-- l'ordre d'import (et qu'une legislature close soit reimportee ou non).
ON CONFLICT (acte_uid) DO UPDATE
    SET
        reunion_ref = EXCLUDED.reunion_ref,
        odj_ref = EXCLUDED.odj_ref,
        row_hash = EXCLUDED.row_hash,
        legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE EXCLUDED.legislature_snapshot > acte_reunion_snapshot.legislature_snapshot;
