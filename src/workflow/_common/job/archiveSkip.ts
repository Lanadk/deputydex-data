import * as fs from "fs";
import * as path from "path";
import { Logger, LogLevel } from "../../../utils/logger";

// ==============================================================================
// LÉGISLATURES CLOSES : ne pas reparser ni réimporter une archive déjà en base
// ==============================================================================
// `monitor_data_download.imported_checksum` retient l'empreinte de l'archive au
// dernier import complet (markArchivesImported.ts). Parser et import posent la
// même question à ce module, pour sauter les mêmes législatures : sauter le seul
// parsing laisserait les anciennes tables JSON se réimporter.
//
// La règle porte sur un domaine entier : toutes ses législatures closes sont
// sautées, ou aucune. Les projections laissent gagner la dernière archive
// importée : réimporter la 15e sans la 16e écraserait des lignes communes avec
// des valeurs plus anciennes.
//
// Forcer le retraitement (après une correction de parseur ou de projection) :
// option `--force`, ou variable d'environnement FORCE_REIMPORT=1.
// ==============================================================================

export type ImportDomain =
    | "acteurs" | "organes" | "mandats" | "scrutins" | "amendements" | "dossiers"
    | "dossiers_legislatifs" | "documents" | "documents_parlementaires"
    | "reunions" | "questions" | "debats";

/** Domaines de `ref_data_domains` (= dossiers de unzip/<législature>/) lus par chaque job. */
export const SOURCE_DOMAINS: Record<ImportDomain, string[]> = {
    acteurs: ["acteurs"],
    organes: ["acteurs"],
    mandats: ["acteurs"],
    scrutins: ["scrutins"],
    amendements: ["amendements"],
    dossiers: ["dossiers_legislatifs"],
    dossiers_legislatifs: ["dossiers_legislatifs"],
    documents: ["dossiers_legislatifs"],
    documents_parlementaires: ["dossiers_legislatifs"],
    reunions: ["reunions"],
    questions: ["questions_gouvernement", "questions_orales_sans_debat", "questions_ecrites"],
    debats: ["debats"],
};

export interface ArchiveSource {
    sourceId: number;
    legislature: number;
    domain: string;
    downloaded: boolean;
    checksum: string | null;
    importedChecksum: string | null;
    /** Des fichiers extraits sont présents dans unzip/<législature>/<domaine>/. */
    hasFiles: boolean;
}

/** Législatures closes dont le domaine n'a rien de nouveau à importer. */
export function skippedLegislatures(
    sources: ArchiveSource[],
    domain: ImportDomain,
    currentLegislature: number | null,
    force: boolean
): number[] {
    if (force || currentLegislature === null) return [];

    const closed = sources.filter(
        (s) => SOURCE_DOMAINS[domain].includes(s.domain) && s.legislature < currentLegislature
    );
    // Une source sans fichier (jamais téléchargée) n'a rien à apporter.
    const pending = closed.some(
        (s) => s.hasFiles && (!s.downloaded || !s.checksum || s.checksum !== s.importedChecksum)
    );

    return pending ? [] : [...new Set(closed.map((s) => s.legislature))].sort((a, b) => a - b);
}

export function isForced(): boolean {
    return process.argv.includes("--force") || process.env.FORCE_REIMPORT === "1";
}

const UNZIP_DIR = path.resolve(__dirname, "../../../../..", "data", "download", "unzip");

function hasFiles(legislature: number, domain: string): boolean {
    const dir = path.join(UNZIP_DIR, String(legislature), domain);
    return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
}

export async function readArchiveState(): Promise<{ sources: ArchiveSource[]; current: number | null }> {
    // Import tardif : le pool exige les variables de connexion dès son chargement.
    const { writerPool } = await import("../infrastructure/db/pool");

    const { rows } = await writerPool.query<Omit<ArchiveSource, "hasFiles">>(`
        SELECT s.id AS "sourceId", l.number AS legislature, d.code AS domain,
               COALESCE(m.downloaded, false) AS downloaded, m.checksum,
               m.imported_checksum AS "importedChecksum"
        FROM param_data_sources s
        JOIN param_legislatures l ON l.id = s.legislature_id
        JOIN ref_data_domains d ON d.id = s.domain_id
        LEFT JOIN monitor_data_download m ON m.source_id = s.id
    `);
    const current = await writerPool.query<{ number: number }>(
        "SELECT MAX(number) AS number FROM param_current_legislatures"
    );

    return {
        sources: rows.map((r) => ({ ...r, hasFiles: hasFiles(r.legislature, r.domain) })),
        current: current.rows[0]?.number ?? null,
    };
}

export async function legislaturesToSkip(domain: ImportDomain, logger = new Logger(LogLevel.INFO)): Promise<number[]> {
    if (isForced()) return [];

    const { sources, current } = await readArchiveState();
    const skipped = skippedLegislatures(sources, domain, current, false);
    if (skipped.length) {
        logger.info(`⏭️  ${domain} : législature(s) ${skipped.join(", ")} déjà importée(s), ignorée(s) (--force pour les retraiter)`);
    }
    return skipped;
}

/** Dossiers de tables JSON (un par législature) à importer pour ce domaine. */
export async function legislaturesToImport(
    tablesDir: string,
    domain: ImportDomain,
    logger?: Logger
): Promise<string[]> {
    const skipped = await legislaturesToSkip(domain, logger);
    return fs
        .readdirSync(tablesDir)
        .filter((name) => /^\d+$/.test(name) && !skipped.includes(Number(name)))
        .sort();
}
