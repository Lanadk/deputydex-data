INSERT INTO acte_vote_snapshot (
    acte_uid,
    vote_ref,
    row_hash,
    legislature_snapshot
)
SELECT
    data->>'acte_uid',
    data->>'vote_ref',
    md5(data::text),
    (data->>'legislature_snapshot')::integer
FROM (
    SELECT DISTINCT ON (data->>'acte_uid', data->>'vote_ref') data
    FROM acte_vote_raw
    ORDER BY data->>'acte_uid', data->>'vote_ref', (data->>'legislature_snapshot')::int DESC, md5(data::text)
) dedup

-- Comme pour les dossiers et les actes : la legislature la plus recente gagne, quel que soit
-- l'ordre d'import (et qu'une legislature close soit reimportee ou non).
ON CONFLICT (acte_uid, vote_ref) DO UPDATE
    SET
        row_hash = EXCLUDED.row_hash,
        legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE EXCLUDED.legislature_snapshot > acte_vote_snapshot.legislature_snapshot;
