import { spawn } from "child_process";
import path from "path";
import { Logger, LogLevel } from "../../utils/logger";
import { MAX_BODY_CHARS, notifyHealthcheckFromEnv } from "../_common/job/notifyHealthcheck";

// ==============================================================================
// UPDATE ALL — équivalent non interactif de `workflow_update` (menu.sh)
// ==============================================================================
// Point d'entrée du cron quotidien en prod (deputydex-infrastructure > deploy-cron-jobs).
// Enchaîne download → parse → import (--auto-cleanup) → purge des anciens
// téléchargements (7 derniers gardés) → referentials →
// enrichment → refresh des vues matérialisées → log de monitoring → vidage du
// cache du front (revalidateFrontCache.ts) → préchauffage du cache du front
// (warmFrontCache.ts) → contrôle des vues en retard sur leur .sql
// (checkViews.ts), et s'arrête
// à la première étape en échec (code de sortie non nul -> visible dans le log
// du cron).
//
// Le résultat du run est signalé à healthchecks.io (notifyHealthcheck.ts), qui
// envoie un mail en cas d'échec ou sans succès depuis 36 h.
//
// Chaque étape tourne dans son propre process ts-node, comme dans menu.sh :
// chaque job garde son cycle de vie habituel (pool ouvert/fermé par son entrée
// CLI) et la mémoire du parser est rendue à la fin de son étape.
//
// Les législatures closes déjà importées sont ignorées par le parser et l'import
// (cf. _common/job/archiveSkip.ts).
//
// Usage : npx ts-node src/workflow/update/updateAll.ts [--force]
// ==============================================================================

export interface UpdateStep {
    label: string;
    script: string; // relatif à src/
    args?: string[];
}

export const UPDATE_STEPS: UpdateStep[] = [
    { label: "Download", script: "workflow/download/job/trtCollecteData.ts" },
    { label: "Parser", script: "workflow/parser/job/trtCheckCollecte.ts" },
    { label: "Import", script: "workflow/import/job/trtImportCollecte.ts", args: ["--auto-cleanup"] },
    // Parsing et import complets : les archives closes ne seront plus retraitées.
    { label: "Mark imported archives", script: "workflow/_common/job/markArchivesImported.ts" },
    // Après l'import : les zips de la collecte du jour ne servent plus. Non bloquant.
    { label: "Purge old downloads", script: "workflow/download/job/purgeOldDownloads.ts" },
    { label: "Referentials", script: "workflow/referentials/job/trtUpdateReferentials.ts" },
    { label: "Enrichment", script: "workflow/enrichment/job/trtEnrichmentCollecte.ts" },
    { label: "Aggregat (refresh)", script: "workflow/aggregat/job/trtAggregatCollecte.ts" },
    { label: "Dataset update monitoring", script: "workflow/_common/job/logDatasetUpdate.ts" },
    // En dernier : le front relit la base (données ET date de mise à jour ci-dessus).
    { label: "Front cache revalidation", script: "workflow/_common/job/revalidateFrontCache.ts" },
    // Juste après le vidage : le front recharge ses pages principales. Non bloquant.
    { label: "Front cache warm-up", script: "workflow/_common/job/warmFrontCache.ts" },
    // Tout à la fin, pour ne retarder ni les données ni le front : fait échouer le
    // run si une vue en base est en retard sur son .sql, avec la commande à lancer.
    { label: "Check views", script: "workflow/aggregat/job/checkViews.ts" },
];

const srcDir = path.resolve(__dirname, "../..");
const repoRoot = path.resolve(srcDir, "..");
const tsNodeBin = path.join(repoRoot, "node_modules", ".bin", process.platform === "win32" ? "ts-node.cmd" : "ts-node");

export interface StepResult {
    ok: boolean;
    reason?: string;
}

/**
 * Lance une commande, recopie sa sortie telle quelle (log du cron) et la passe à
 * `onOutput` pour pouvoir joindre la fin du log à l'alerte.
 */
export function runCommand(
    command: string,
    args: string[],
    onOutput: (chunk: string) => void,
    options: { cwd?: string; shell?: boolean } = {}
): Promise<StepResult> {
    return new Promise(done => {
        const child = spawn(command, args, { ...options, stdio: ["inherit", "pipe", "pipe"], env: process.env });
        for (const [source, target] of [[child.stdout, process.stdout], [child.stderr, process.stderr]] as const) {
            source.setEncoding("utf8");
            source.on("data", (chunk: string) => {
                target.write(chunk);
                onOutput(chunk);
            });
        }
        child.on("error", error => done({ ok: false, reason: error.message }));
        child.on("close", (status, signal) =>
            done(status === 0 ? { ok: true } : { ok: false, reason: `exit code ${status ?? signal}` })
        );
    });
}

function runStep(step: UpdateStep, onOutput: (chunk: string) => void): Promise<StepResult> {
    return runCommand(tsNodeBin, [step.script, ...(step.args ?? [])], onOutput, {
        cwd: srcDir,
        shell: process.platform === "win32",
    });
}

export interface UpdateDependencies {
    steps?: UpdateStep[];
    run?: typeof runStep;
    notify?: typeof notifyHealthcheckFromEnv;
}

async function main({ steps = UPDATE_STEPS, run = runStep, notify = notifyHealthcheckFromEnv }: UpdateDependencies = {}): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    // --force : retraite aussi les législatures closes (transmis aux étapes).
    if (process.argv.includes("--force")) process.env.FORCE_REIMPORT = "1";
    const startedAt = Date.now();
    logger.info(`======== UPDATE ALL — ${new Date().toISOString()} ========`);

    for (const step of steps) {
        const stepStartedAt = Date.now();
        logger.info(`▶ ${step.label} (${step.script})...`);

        let tail = "";
        const result = await run(step, chunk => {
            tail = (tail + chunk).slice(-MAX_BODY_CHARS);
        });

        const duration = Math.round((Date.now() - stepStartedAt) / 1000);
        if (!result.ok) {
            const summary = `✗ ${step.label} failed after ${duration}s (${result.reason}) — update interrompu`;
            logger.error(summary);
            process.exitCode = 1;
            // Le résumé en tête, puis la fin du log de l'étape, dans la limite d'envoi.
            const header = `${summary}\n\n`;
            await notify(logger, false, header + tail.slice(-(MAX_BODY_CHARS - header.length)));
            return;
        }
        logger.success(`✓ ${step.label} done (${duration}s)`);
    }

    const total = Math.round((Date.now() - startedAt) / 1000);
    logger.success(`🎉 Update completed in ${total}s`);
    await notify(logger, true, `Update completed in ${total}s`);
}

if (require.main === module) {
    void main();
}

export { main };
