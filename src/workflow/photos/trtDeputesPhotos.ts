/**
 * Photos des députés d'une législature : télécharge la photo officielle de
 * l'Assemblée, détoure le fond (en local), range le PNG 150×192 dans le front et
 * complète `ref_acteurs_photos` (fichier SQL et base). Idempotent : un député qui
 * a déjà sa photo sur la législature n'est pas retraité.
 *
 *   npx dotenv -e .env.local -- npx ts-node src/workflow/photos/trtDeputesPhotos.ts \
 *       --legislature=15 --front=../deputydex-front [--limit=5] [--dry-run=dossier]
 *
 * `--dry-run` écrit les images dans le dossier donné, sans toucher au front ni au
 * référentiel. Ensuite : rafraîchir `agg_deputes_cards` (job d'agrégats).
 */
import { removeBackground } from "@imgly/background-removal-node";
import * as fs from "fs";
import * as path from "path";
import sharp from "sharp";
import { writerPool } from "../_common/infrastructure/db/pool";
import { appendToReferential, buildPhotoPath, readReferential, PhotoRow, buildOfficialPhotoUrl } from "./photos.utils";

const REFERENTIAL = path.resolve(__dirname, "../../sql/scripts/acteurs/referentials/ref_acteurs_photos.sql");
const PAUSE_MS = 500;

const option = (name: string): string | undefined =>
    process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

async function removePhotoBackground(jpeg: Buffer): Promise<Buffer> {
    const png = await removeBackground(new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), {
        output: { format: "image/png" },
    });
    return sharp(Buffer.from(await png.arrayBuffer()))
        .resize(150, 192, { fit: "cover", position: "top" })
        .png()
        .toBuffer();
}

async function main(): Promise<void> {
    const legislature = Number(option("legislature"));
    const dryRunDir = option("dry-run");
    const front = option("front");
    const limit = Number(option("limit") ?? Infinity);
    if (!Number.isInteger(legislature) || (!dryRunDir && !front)) {
        throw new Error("Attendu : --legislature=N et --front=<dépôt du front> (ou --dry-run=<dossier>)");
    }
    const rootDir = dryRunDir ?? path.join(front!, "public");
    if (!dryRunDir && !fs.existsSync(rootDir)) throw new Error(`Dossier introuvable : ${rootDir}`);

    const sql = fs.readFileSync(REFERENTIAL, "utf8");
    const done = new Set(
        readReferential(sql)
            .filter((r) => r.legislature === legislature && r.photoPath !== "null")
            .map((r) => r.acteurUid),
    );
    const { rows: deputes } = await writerPool.query<{ uid: string; prenom: string; nom: string }>(
        `SELECT a.uid, a.prenom, a.nom FROM acteurs a
         WHERE EXISTS (SELECT 1 FROM mandats m WHERE m.acteur_uid = a.uid
                       AND m.type_organe = 'ASSEMBLEE' AND m.legislature = $1)
         ORDER BY a.nom, a.prenom`,
        [legislature],
    );
    const pending = deputes.filter((d) => !done.has(d.uid)).slice(0, limit);
    console.log(`Législature ${legislature} : ${deputes.length} députés, ${pending.length} photo(s) à traiter`);

    const additions: PhotoRow[] = [];
    const failures: string[] = [];
    for (const [i, depute] of pending.entries()) {
        const photoPath = buildPhotoPath(legislature, depute.uid, depute.prenom, depute.nom);
        const filePath = dryRunDir ? path.join(dryRunDir, path.basename(photoPath)) : path.join(rootDir, photoPath);
        try {
            // Image déjà produite par un passage interrompu : seule la ligne manque.
            if (!fs.existsSync(filePath)) {
                const response = await fetch(buildOfficialPhotoUrl(legislature, depute.uid), { signal: AbortSignal.timeout(30_000) });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const image = await removePhotoBackground(Buffer.from(await response.arrayBuffer()));
                fs.mkdirSync(path.dirname(filePath), { recursive: true });
                fs.writeFileSync(filePath, image);
                await new Promise((r) => setTimeout(r, PAUSE_MS));
            }
            additions.push({ acteurUid: depute.uid, legislature, photoPath });
        } catch (error) {
            failures.push(`${depute.uid} ${depute.prenom} ${depute.nom} : ${error instanceof Error ? error.message : error}`);
        }
        if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${pending.length}`);
    }

    if (!dryRunDir && additions.length) {
        const createdAt = new Date().toISOString().replace("T", " ").replace("Z", "");
        fs.writeFileSync(REFERENTIAL, appendToReferential(sql, additions, createdAt));
        for (const a of additions) {
            await writerPool.query(
                `INSERT INTO ref_acteurs_photos (id, acteur_uid, legislature, photo_path)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (acteur_uid, legislature) DO UPDATE SET photo_path = EXCLUDED.photo_path`,
                [readId(a), a.acteurUid, a.legislature, a.photoPath],
            );
        }
    }

    function readId(row: PhotoRow): number {
        referentialRows ??= readReferential(fs.readFileSync(REFERENTIAL, "utf8"));
        return referentialRows.find((r) => r.acteurUid === row.acteurUid && r.legislature === row.legislature)!.id;
    }

    console.log(`Terminé : ${additions.length} photo(s), ${failures.length} échec(s)`);
    failures.forEach((e) => console.log(`  ${e}`));
}

let referentialRows: ReturnType<typeof readReferential> | undefined;

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => writerPool.end());
