/**
 * Photos des députés d'une législature : télécharge la photo officielle de
 * l'Assemblée, détoure le fond (en local), range le PNG 150×192 dans le front et
 * complète `ref_acteurs_photos` (fichier SQL et base). Idempotent : un député qui
 * a déjà sa photo sur la législature n'est pas retraité.
 *
 *   npx dotenv -e .env.local -- npx ts-node src/workflow/photos/trtPhotosDeputes.ts \
 *       --legislature=15 --front=../deputydex-front [--limit=5] [--essai=dossier]
 *
 * `--essai` écrit les images dans le dossier donné, sans toucher au front ni au
 * référentiel. Ensuite : rafraîchir `agg_deputes_cards` (job d'agrégats).
 */
import { removeBackground } from "@imgly/background-removal-node";
import * as fs from "fs";
import * as path from "path";
import sharp from "sharp";
import { writerPool } from "../_common/infrastructure/db/pool";
import { ajouterAuReferentiel, cheminPhoto, lireReferentiel, PhotoRow, urlPhotoAN } from "./photos.utils";

const REFERENTIEL = path.resolve(__dirname, "../../sql/scripts/acteurs/referentials/ref_acteurs_photos.sql");
const PAUSE_MS = 500;

const option = (nom: string): string | undefined =>
    process.argv.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3);

async function detourer(jpeg: Buffer): Promise<Buffer> {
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
    const essai = option("essai");
    const front = option("front");
    const limite = Number(option("limit") ?? Infinity);
    if (!Number.isInteger(legislature) || (!essai && !front)) {
        throw new Error("Attendu : --legislature=N et --front=<dépôt du front> (ou --essai=<dossier>)");
    }
    const racine = essai ?? path.join(front!, "public");
    if (!essai && !fs.existsSync(racine)) throw new Error(`Dossier introuvable : ${racine}`);

    const sql = fs.readFileSync(REFERENTIEL, "utf8");
    const faites = new Set(
        lireReferentiel(sql)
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
    const aFaire = deputes.filter((d) => !faites.has(d.uid)).slice(0, limite);
    console.log(`Législature ${legislature} : ${deputes.length} députés, ${aFaire.length} photo(s) à traiter`);

    const ajouts: PhotoRow[] = [];
    const echecs: string[] = [];
    for (const [i, depute] of aFaire.entries()) {
        const photoPath = cheminPhoto(legislature, depute.uid, depute.prenom, depute.nom);
        const fichier = essai ? path.join(essai, path.basename(photoPath)) : path.join(racine, photoPath);
        try {
            // Image déjà produite par un passage interrompu : seule la ligne manque.
            if (!fs.existsSync(fichier)) {
                const reponse = await fetch(urlPhotoAN(legislature, depute.uid), { signal: AbortSignal.timeout(30_000) });
                if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
                const image = await detourer(Buffer.from(await reponse.arrayBuffer()));
                fs.mkdirSync(path.dirname(fichier), { recursive: true });
                fs.writeFileSync(fichier, image);
                await new Promise((r) => setTimeout(r, PAUSE_MS));
            }
            ajouts.push({ acteurUid: depute.uid, legislature, photoPath });
        } catch (error) {
            echecs.push(`${depute.uid} ${depute.prenom} ${depute.nom} : ${error instanceof Error ? error.message : error}`);
        }
        if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${aFaire.length}`);
    }

    if (!essai && ajouts.length) {
        const createdAt = new Date().toISOString().replace("T", " ").replace("Z", "");
        fs.writeFileSync(REFERENTIEL, ajouterAuReferentiel(sql, ajouts, createdAt));
        for (const a of ajouts) {
            await writerPool.query(
                `INSERT INTO ref_acteurs_photos (id, acteur_uid, legislature, photo_path)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (acteur_uid, legislature) DO UPDATE SET photo_path = EXCLUDED.photo_path`,
                [lireId(a), a.acteurUid, a.legislature, a.photoPath],
            );
        }
    }

    function lireId(row: PhotoRow): number {
        lignes ??= lireReferentiel(fs.readFileSync(REFERENTIEL, "utf8"));
        return lignes.find((r) => r.acteurUid === row.acteurUid && r.legislature === row.legislature)!.id;
    }

    console.log(`Terminé : ${ajouts.length} photo(s), ${echecs.length} échec(s)`);
    echecs.forEach((e) => console.log(`  ${e}`));
}

let lignes: ReturnType<typeof lireReferentiel> | undefined;

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => writerPool.end());
