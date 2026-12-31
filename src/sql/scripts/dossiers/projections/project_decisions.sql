INSERT INTO acte_decision_snapshot (
    acte_uid,
    famille_code,
    libelle,
    row_hash,
    legislature_snapshot
)
SELECT
    data->>'acte_uid',
    data->>'famille_code',
    data->>'libelle',
    md5(data::text),
    (data->>'legislature_snapshot')::integer
FROM (
    SELECT DISTINCT ON (data->>'acte_uid') data
    FROM acte_decision_raw
    ORDER BY data->>'acte_uid', (data->>'legislature_snapshot')::int DESC, md5(data::text)
) dedup

-- Comme pour les dossiers et les actes : la legislature la plus recente gagne, quel que soit
-- l'ordre d'import (et qu'une legislature close soit reimportee ou non).
ON CONFLICT (acte_uid) DO UPDATE
    SET
        famille_code = EXCLUDED.famille_code,
        libelle = EXCLUDED.libelle,
        row_hash = EXCLUDED.row_hash,
        legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE EXCLUDED.legislature_snapshot > acte_decision_snapshot.legislature_snapshot;
