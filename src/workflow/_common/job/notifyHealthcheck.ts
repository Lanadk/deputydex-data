import { parse } from "dotenv";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { Logger, LogLevel } from "../../../utils/logger";

// ==============================================================================
// NOTIFY HEALTHCHECK — alerte par mail quand l'update échoue ou ne tourne pas
// ==============================================================================
// `updateAll` envoie un ping à healthchecks.io en fin de run :
//   - succès : HEALTHCHECK_URL ;
//   - échec  : HEALTHCHECK_URL/fail, avec l'étape en échec et la fin du log.
// Le service envoie le mail sur un ping d'échec, et aussi quand aucun ping de
// succès n'arrive dans le délai réglé sur le « check » (Period 1 jour + Grace
// Time 12 h = 36 h) : VPS éteint, cron absent ou run bloqué compris. L'adresse
// mail est réglée dans le compte healthchecks.io, pas ici.
//
// Sans HEALTHCHECK_URL (poste local), l'envoi est ignoré. Un envoi raté ne fait
// pas échouer l'update : l'absence de ping de succès finit par alerter.
//
// Vérifier la chaîne d'alerte : npx ts-node src/workflow/_common/job/notifyHealthcheck.ts fail
// puis revenir au vert       : npx ts-node src/workflow/_common/job/notifyHealthcheck.ts ok
// ==============================================================================

// healthchecks.io garde les 100 000 PREMIERS octets : on coupe nous-mêmes pour
// envoyer la fin. 20 000 caractères restent sous la limite même en UTF-8.
export const MAX_BODY_CHARS = 20_000;

export type PingOutcome = { status: "skipped" } | { status: "sent" } | { status: "failed"; reason: string };

export interface PingOptions {
    url: string | undefined;
    success: boolean;
    body?: string;
    fetchFn?: typeof fetch;
    attempts?: number;
    timeoutMs?: number;
}

export async function pingHealthcheck({ url, success, body = "", fetchFn = fetch, attempts = 3, timeoutMs = 10_000 }: PingOptions): Promise<PingOutcome> {
    if (!url) return { status: "skipped" };

    const base = url.replace(/\/+$/, "");
    let reason = "";
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            const response = await fetchFn(success ? base : `${base}/fail`, {
                method: "POST",
                body: body.slice(-MAX_BODY_CHARS),
                signal: AbortSignal.timeout(timeoutMs),
            });
            if (response.ok) return { status: "sent" };
            reason = `réponse ${response.status}`;
        } catch (error) {
            reason = error instanceof Error ? error.message : String(error);
        }
    }
    return { status: "failed", reason };
}

/** Masque les mots de passe et secrets avant qu'un log ne sorte du serveur. */
export function redactSecrets(text: string, env: Record<string, string | undefined>): string {
    let redacted = text.replace(/(\w+:\/\/)[^\s/@]+@/g, "$1***@");
    for (const [key, value] of Object.entries(env)) {
        if (value && value.length >= 4 && /PASSWORD|PWD|SECRET|TOKEN|HEALTHCHECK/i.test(key)) {
            redacted = redacted.split(value).join("***");
        }
    }
    return redacted;
}

/** Environnement du process complété par le .env du repo, sans modifier process.env. */
function readEnv(): Record<string, string | undefined> {
    const rootDir = resolve(__dirname, "../../../..");
    const envPath = [".env.local", ".env"].map(name => resolve(rootDir, name)).find(path => existsSync(path));
    return { ...(envPath ? parse(readFileSync(envPath)) : {}), ...process.env };
}

/** Ping d'après la configuration de l'environnement. Ne lève jamais d'erreur. */
export async function notifyHealthcheckFromEnv(logger: Logger, success: boolean, body = ""): Promise<PingOutcome> {
    const env = readEnv();
    const outcome = await pingHealthcheck({ url: env.HEALTHCHECK_URL, success, body: redactSecrets(body, env) });

    if (outcome.status === "skipped") logger.warn("Alerte non configurée (HEALTHCHECK_URL absent) : aucun ping envoyé");
    else if (outcome.status === "failed") logger.warn(`Ping healthchecks non envoyé : ${outcome.reason}`);
    else logger.info(`📨 Ping healthchecks envoyé (${success ? "succès" : "échec"})`);
    return outcome;
}

async function main(): Promise<void> {
    const mode = process.argv[2];
    if (mode !== "ok" && mode !== "fail") {
        console.error("Usage : notifyHealthcheck.ts ok|fail");
        process.exitCode = 1;
        return;
    }
    const outcome = await notifyHealthcheckFromEnv(new Logger(LogLevel.INFO), mode === "ok", `Test manuel (${mode})`);
    if (outcome.status !== "sent") process.exitCode = 1;
}

if (require.main === module) {
    void main();
}
