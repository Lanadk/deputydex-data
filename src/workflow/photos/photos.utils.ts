/** Fonctions pures de la commande des photos de députés (`trtPhotosDeputes.ts`). */

export interface PhotoRow {
    acteurUid: string;
    legislature: number;
    photoPath: string;
}

/** Photo officielle : son nom est l'identifiant de l'acteur sans le préfixe « PA ». */
export function urlPhotoAN(legislature: number, acteurUid: string): string {
    return `https://www2.assemblee-nationale.fr/static/tribun/${legislature}/photos/${acteurUid.replace(/^PA/, "")}.jpg`;
}

export function cheminPhoto(legislature: number, acteurUid: string, prenom: string, nom: string): string {
    const identite = `${prenom}_${nom}`.replace(/[^\p{L}\p{N}-]+/gu, "_");
    return `/tribun/${legislature}/photos_deputes_nobg/${acteurUid.replace(/^PA/, "")}_${identite}.png`;
}

const LIGNE = /VALUES \((\d+), '(PA\d+)', (\d+), '((?:[^']|'')*)'/g;

/** Lignes déjà présentes dans le référentiel SQL. */
export function lireReferentiel(sql: string): Array<PhotoRow & { id: number }> {
    return [...sql.matchAll(LIGNE)].map((m) => ({
        id: Number(m[1]),
        acteurUid: m[2]!,
        legislature: Number(m[3]),
        photoPath: m[4]!.replace(/''/g, "'"),
    }));
}

export function instructionSql(id: number, row: PhotoRow, createdAt: string): string {
    const chemin = row.photoPath.replace(/'/g, "''");
    return [
        `INSERT INTO public.ref_acteurs_photos (id, acteur_uid, legislature, photo_path, created_at) VALUES (${id}, '${row.acteurUid}', ${row.legislature}, '${chemin}', '${createdAt}') ON CONFLICT (id) DO UPDATE SET`,
        "  acteur_uid = EXCLUDED.acteur_uid,",
        "  legislature = EXCLUDED.legislature,",
        "  photo_path = EXCLUDED.photo_path;",
    ].join("\n");
}

/**
 * Ajoute les lignes au référentiel. Un député déjà présent sur la législature
 * (chemin « null ») garde son identifiant : seul son chemin change.
 */
export function ajouterAuReferentiel(sql: string, rows: PhotoRow[], createdAt: string): string {
    const existantes = lireReferentiel(sql);
    let id = existantes.reduce((max, r) => Math.max(max, r.id), 0);
    let resultat = sql;
    const ajouts: string[] = [];
    for (const row of rows) {
        const deja = existantes.find((r) => r.acteurUid === row.acteurUid && r.legislature === row.legislature);
        if (deja) {
            const avant = `VALUES (${deja.id}, '${row.acteurUid}', ${row.legislature}, '${deja.photoPath.replace(/'/g, "''")}'`;
            const apres = `VALUES (${deja.id}, '${row.acteurUid}', ${row.legislature}, '${row.photoPath.replace(/'/g, "''")}'`;
            resultat = resultat.replace(avant, () => apres);
        } else {
            ajouts.push(instructionSql(++id, row, createdAt));
        }
    }
    return ajouts.length ? `${resultat.replace(/\n*$/, "\n")}${ajouts.join("\n")}\n` : resultat;
}
