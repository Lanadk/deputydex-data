import { createHash } from "crypto";
import { readFileSync } from "fs";
import { SqlExecutor } from "./sqlRunner";

// ==============================================================================
// EMPREINTE DES VUES MATÉRIALISÉES
// ==============================================================================
// À la création d'une vue, on enregistre le SHA-256 de son .sql dans le commentaire
// de la vue (COMMENT ON MATERIALIZED VIEW ... IS 'sql-sha256:<hash>'). checkViews.ts
// compare ensuite ce commentaire au .sql du repo pour repérer une vue dont la
// définition en base est en retard sur le code (deputydex-data#91).
// ==============================================================================

export const FINGERPRINT_PREFIX = "sql-sha256:";

/** Lignes `-- [etape:nom]` : de la documentation pour le front, sans effet sur la définition de la vue. */
const BALISE_ETAPE = /^[ \t]*-- \[\/?etape:[a-z0-9-]+\][ \t]*\n/gm;

/** Fins de ligne normalisées : un checkout CRLF (Windows) donne la même empreinte qu'en LF. */
export function sqlFingerprint(sql: string): string {
    return FINGERPRINT_PREFIX + createHash("sha256").update(sql.replace(/\r\n/g, "\n").replace(BALISE_ETAPE, "")).digest("hex");
}

export function fileFingerprint(filePath: string): string {
    return sqlFingerprint(readFileSync(filePath, "utf-8"));
}

export interface ViewState {
    exists: boolean;
    /** Commentaire de la vue (null : vue absente ou sans commentaire). */
    comment: string | null;
}

/** État en base de chaque vue demandée, en une requête. */
export async function readViewStates(executor: SqlExecutor, viewNames: readonly string[]): Promise<Map<string, ViewState>> {
    const { rows } = await executor.query<{ name: string; exists: boolean; comment: string | null }>(
        `SELECT name,
                to_regclass(name) IS NOT NULL AS exists,
                obj_description(to_regclass(name), 'pg_class') AS comment
         FROM unnest($1::text[]) AS name`,
        [viewNames]
    );
    return new Map(rows.map(row => [row.name, { exists: row.exists, comment: row.comment }]));
}

export async function viewExists(executor: SqlExecutor, viewName: string): Promise<boolean> {
    return (await readViewStates(executor, [viewName])).get(viewName)?.exists ?? false;
}

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/i;

/** Enregistre l'empreinte du .sql sur la vue. COMMENT n'accepte pas de paramètre : nom et empreinte sont contrôlés avant. */
export async function stampView(executor: SqlExecutor, viewName: string, fingerprint: string): Promise<void> {
    if (!IDENTIFIER.test(viewName)) {
        throw new Error(`Nom de vue invalide : ${viewName}`);
    }
    if (!/^sql-sha256:[0-9a-f]{64}$/.test(fingerprint)) {
        throw new Error(`Empreinte invalide : ${fingerprint}`);
    }
    await executor.query(`COMMENT ON MATERIALIZED VIEW ${viewName} IS '${fingerprint}';`);
}
