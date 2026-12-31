INSERT INTO acte_texte_associe_snapshot (
    acte_uid,
    reference_texte,
    type_texte,
    row_hash,
    legislature_snapshot
)
SELECT
    data->>'acte_uid',
    data->>'reference_texte',
    data->>'type_texte',
    md5(data::text),
    (data->>'legislature_snapshot')::integer
FROM (
    SELECT DISTINCT ON (data->>'acte_uid', data->>'reference_texte') data
    FROM acte_texte_associe_raw
    ORDER BY data->>'acte_uid', data->>'reference_texte', (data->>'legislature_snapshot')::int DESC, md5(data::text)
) dedup

-- Comme pour les dossiers et les actes : la legislature la plus recente gagne, quel que soit
-- l'ordre d'import (et qu'une legislature close soit reimportee ou non).
ON CONFLICT (acte_uid, reference_texte) DO UPDATE
    SET
        type_texte = EXCLUDED.type_texte,
        row_hash = EXCLUDED.row_hash,
        legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE EXCLUDED.legislature_snapshot > acte_texte_associe_snapshot.legislature_snapshot;
