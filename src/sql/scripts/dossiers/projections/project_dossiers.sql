INSERT INTO dossier_parlementaire_snapshot (
    uid,
    legislature,
    titre,
    titre_chemin,
    senat_chemin,
    procedure_code,
    procedure_libelle,
    row_hash,
    legislature_snapshot
)
SELECT
    data->>'uid',
    (data->>'legislature')::integer,
    data->>'titre',
    data->>'titre_chemin',
    data->>'senat_chemin',
    data->>'procedure_code',
    data->>'procedure_libelle',
    md5(data::text),
    (data->>'legislature_snapshot')::integer
FROM (
    SELECT DISTINCT ON (data->>'uid') data
    FROM dossier_parlementaire_raw
    ORDER BY data->>'uid', (data->>'legislature_snapshot')::int DESC, md5(data::text)
) dedup

-- Un dossier repris d'une législature à l'autre figure dans plusieurs archives :
-- la plus récente gagne (comme pour les actes), quel que soit l'ordre d'import.
ON CONFLICT (uid) DO UPDATE
    SET
        legislature          = EXCLUDED.legislature,
        titre                = EXCLUDED.titre,
        titre_chemin         = EXCLUDED.titre_chemin,
        senat_chemin         = EXCLUDED.senat_chemin,
        procedure_code       = EXCLUDED.procedure_code,
        procedure_libelle    = EXCLUDED.procedure_libelle,
        row_hash             = EXCLUDED.row_hash,
        legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE EXCLUDED.legislature_snapshot > dossier_parlementaire_snapshot.legislature_snapshot;