/** Fonctions pures de la commande des photos de députés (`trtDeputesPhotos.ts`). */

export interface PhotoRow {
    acteurUid: string;
    legislature: number;
    photoPath: string;
}

/** Photo officielle : son nom est l'identifiant de l'acteur sans le préfixe « PA ». */
export function buildOfficialPhotoUrl(legislature: number, acteurUid: string): string {
    return `https://www2.assemblee-nationale.fr/static/tribun/${legislature}/photos/${acteurUid.replace(/^PA/, "")}.jpg`;
}

export function buildPhotoPath(legislature: number, acteurUid: string, prenom: string, nom: string): string {
    const fullName = `${prenom}_${nom}`.replace(/[^\p{L}\p{N}-]+/gu, "_");
    return `/tribun/${legislature}/photos_deputes_nobg/${acteurUid.replace(/^PA/, "")}_${fullName}.png`;
}

const INSERT_VALUES = /VALUES \((\d+), '(PA\d+)', (\d+), '((?:[^']|'')*)'/g;

/** Lignes déjà présentes dans le référentiel SQL. */
export function readReferential(sql: string): Array<PhotoRow & { id: number }> {
    return [...sql.matchAll(INSERT_VALUES)].map((m) => ({
        id: Number(m[1]),
        acteurUid: m[2]!,
        legislature: Number(m[3]),
        photoPath: m[4]!.replace(/''/g, "'"),
    }));
}

export function buildInsertStatement(id: number, row: PhotoRow, createdAt: string): string {
    const escapedPath = row.photoPath.replace(/'/g, "''");
    return [
        `INSERT INTO public.ref_acteurs_photos (id, acteur_uid, legislature, photo_path, created_at) SELECT * FROM (VALUES (${id}, '${row.acteurUid}', ${row.legislature}, '${escapedPath}', '${createdAt}'::timestamp)) AS v(id, uid, leg, path, at) WHERE EXISTS (SELECT 1 FROM acteurs a WHERE a.uid = v.uid) ON CONFLICT (id) DO UPDATE SET`,
        "  acteur_uid = EXCLUDED.acteur_uid,",
        "  legislature = EXCLUDED.legislature,",
        "  photo_path = EXCLUDED.photo_path;",
    ].join("\n");
}

/**
 * Ajoute les lignes au référentiel. Un député déjà présent sur la législature
 * (chemin « null ») garde son identifiant : seul son chemin change.
 */
export function appendToReferential(sql: string, rows: PhotoRow[], createdAt: string): string {
    const existing = readReferential(sql);
    let id = existing.reduce((max, r) => Math.max(max, r.id), 0);
    let result = sql;
    const additions: string[] = [];
    for (const row of rows) {
        const match = existing.find((r) => r.acteurUid === row.acteurUid && r.legislature === row.legislature);
        if (match) {
            const before = `VALUES (${match.id}, '${row.acteurUid}', ${row.legislature}, '${match.photoPath.replace(/'/g, "''")}'`;
            const after = `VALUES (${match.id}, '${row.acteurUid}', ${row.legislature}, '${row.photoPath.replace(/'/g, "''")}'`;
            result = result.replace(before, () => after);
        } else {
            additions.push(buildInsertStatement(++id, row, createdAt));
        }
    }
    return additions.length ? `${result.replace(/\n*$/, "\n")}${additions.join("\n")}\n` : result;
}
