import { spawnSync } from "child_process";
import path from "path";
import { Logger, LogLevel } from "../../utils/logger";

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

function main(): void {
    const logger = new Logger(LogLevel.INFO);
    // --force : retraite aussi les législatures closes (transmis aux étapes).
    if (process.argv.includes("--force")) process.env.FORCE_REIMPORT = "1";
    const startedAt = Date.now();
    logger.info(`======== UPDATE ALL — ${new Date().toISOString()} ========`);

    for (const step of UPDATE_STEPS) {
        const stepStartedAt = Date.now();
        logger.info(`▶ ${step.label} (${step.script})...`);

        const result = spawnSync(tsNodeBin, [step.script, ...(step.args ?? [])], {
            cwd: srcDir,
            stdio: "inherit",
            env: process.env,
            shell: process.platform === "win32",
        });

        const duration = Math.round((Date.now() - stepStartedAt) / 1000);
        if (result.error || result.status !== 0) {
            const reason = result.error ? result.error.message : `exit code ${result.status ?? result.signal}`;
            logger.error(`✗ ${step.label} failed after ${duration}s (${reason}) — update interrompu`);
            process.exitCode = 1;
            return;
        }
        logger.success(`✓ ${step.label} done (${duration}s)`);
    }

    const total = Math.round((Date.now() - startedAt) / 1000);
    logger.success(`🎉 Update completed in ${total}s`);
}

if (require.main === module) {
    main();
}

export { main };
