import { config } from "dotenv";
import { existsSync } from "fs";
import { resolve } from "path";
import { Logger, LogLevel } from "../../../utils/logger";

// ==============================================================================
// WARM FRONT CACHE — après revalidateFrontCache dans `updateAll`, et cron du matin
// ==============================================================================
// Le cache serveur du front vient d'être vidé : sans préchauffage, le premier
// visiteur de chaque page paie la requête en base. On demande au front de
// recharger lui-même ses pages principales (il répond tout de suite et travaille
// ensuite ; bilan dans ses logs). Il en fait au plus un par jour : le cron du
// matin ne refait rien si celui d'après l'import a abouti.
// Configuration : `.env` déployé par deputydex-infrastructure.
//
// Jamais bloquant : un front qui refuse ou ne répond pas est signalé en
// avertissement, le cache se remplira au fil des visites.
//
// Usage : npx ts-node src/workflow/_common/job/warmFrontCache.ts
// ==============================================================================

export type WarmOutcome =
    | { status: "skipped"; reason: string }
    | { status: "started" }
    | { status: "not-started"; reason: string }
    | { status: "failed"; reason: string };

export interface WarmOptions {
    url: string | undefined;
    secret: string | undefined;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
}

export async function warmFrontCache({ url, secret, fetchFn = fetch, timeoutMs = 10_000 }: WarmOptions): Promise<WarmOutcome> {
    if (!url || !secret) {
        return { status: "skipped", reason: "non configuré" };
    }

    try {
        const response = await fetchFn(url, {
            method: "POST",
            headers: { Authorization: `Bearer ${secret}` },
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
            return { status: "failed", reason: `le front a répondu ${response.status}` };
        }
        const body: unknown = await response.json().catch(() => null);
        if (isNotStarted(body)) {
            return { status: "not-started", reason: body.reason };
        }
        return { status: "started" };
    } catch (error) {
        return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
    }
}

function isNotStarted(body: unknown): body is { started: false; reason: string } {
    return typeof body === "object" && body !== null
        && (body as { started?: unknown }).started === false
        && typeof (body as { reason?: unknown }).reason === "string";
}

function loadEnv(): void {
    const rootDir = resolve(__dirname, "../../../..");
    const envPath = resolve(rootDir, ".env.local");
    const fallbackEnvPath = resolve(rootDir, ".env");
    if (existsSync(envPath)) config({ path: envPath });
    else if (existsSync(fallbackEnvPath)) config({ path: fallbackEnvPath });
}

const NOT_STARTED_REASONS: Record<string, string> = {
    "done-today": "déjà fait aujourd'hui",
    running: "déjà en cours",
};

async function main(): Promise<void> {
    loadEnv();
    const logger = new Logger(LogLevel.INFO);
    const outcome = await warmFrontCache({
        url: process.env.FRONT_WARM_URL,
        secret: process.env.REVALIDATE_SECRET,
    });

    switch (outcome.status) {
        case "skipped":
            logger.warn(`Cache du front non préchauffé : ${outcome.reason}`);
            return;
        case "started":
            logger.success("🔥 Préchauffage du cache du front lancé (bilan dans les logs du front)");
            return;
        case "not-started":
            logger.info(`Préchauffage du cache du front non relancé : ${NOT_STARTED_REASONS[outcome.reason] ?? outcome.reason}`);
            return;
        case "failed":
            logger.warn(`Cache du front non préchauffé : ${outcome.reason} (il se remplira au fil des visites)`);
    }
}

if (require.main === module) {
    void main();
}
