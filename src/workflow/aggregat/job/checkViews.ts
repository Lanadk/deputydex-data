import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { SqlExecutor } from "../../_common/infrastructure/db/sqlRunner";
import { FINGERPRINT_PREFIX, fileFingerprint, readViewStates, ViewState } from "../../_common/infrastructure/db/viewFingerprint";
import { VIEW_REGISTRY, ViewEntry } from "../registry";

// ==============================================================================
// CHECK VIEWS — les vues matérialisées en base sont-elles à jour de leur .sql ?
// ==============================================================================
// Ni le one-shot (CREATE ... IF NOT EXISTS) ni le refresh n'appliquent un
// changement de définition d'une vue déjà créée (deputydex-data#91). Ce job
// compare, pour chaque vue du registre, l'empreinte du .sql du repo à celle
// enregistrée sur la vue à sa création (voir viewFingerprint.ts) :
//   - à jour            : rien à faire ;
//   - en retard         : le .sql a changé depuis la création → recreateView.ts ;
//   - empreinte inconnue: vue créée avant ce mécanisme (ou à la main) → à
//                         recréer une fois avec recreateView.ts ;
//   - absente           : jamais créée → trtAggregatCollecte-oneshot.ts.
// Signale aussi les vues agg_*/mv_* encore en base mais retirées du registre.
// syncViews.ts traite les quatre cas en une commande. Ne modifie rien. Code de sortie 1 si une vue n'est pas à jour, avec les
// commandes à lancer : l'étape fait échouer le cron (updateAll.ts).
//
// Usage : npx ts-node src/workflow/aggregat/job/checkViews.ts
// ==============================================================================

export type ViewStatus = "up_to_date" | "stale" | "unknown" | "missing";

export interface ViewCheck {
    viewName: string;
    domain: string;
    status: ViewStatus;
}

export function classifyView(expectedFingerprint: string, state: ViewState | undefined): ViewStatus {
    if (!state?.exists) return "missing";
    if (!state.comment?.startsWith(FINGERPRINT_PREFIX)) return "unknown";
    return state.comment === expectedFingerprint ? "up_to_date" : "stale";
}

/** État de chaque vue du registre, dans l'ordre du registre (ordre de création). */
export async function checkViews(executor: SqlExecutor, registry: Record<string, ViewEntry>): Promise<ViewCheck[]> {
    const viewNames = Object.keys(registry);
    const states = await readViewStates(executor, viewNames);
    return viewNames.map(viewName => ({
        viewName,
        domain: registry[viewName].domain,
        status: classifyView(fileFingerprint(registry[viewName].sqlPath), states.get(viewName)),
    }));
}

/**
 * Préfixes des vues gérées par le registre. Une vue matérialisée ainsi nommée
 * mais absente du registre a été retirée du repo (son .sql supprimé) : elle
 * reste en base tant qu'on ne la supprime pas.
 */
export const MANAGED_VIEW_PREFIXES: readonly string[] = ["agg_", "mv_"];

/** Vues matérialisées du schéma courant, nommées avec un des `prefixes`, absentes du registre. */
export async function findRemovedViews(
    executor: SqlExecutor,
    registry: Record<string, ViewEntry>,
    prefixes: readonly string[] = MANAGED_VIEW_PREFIXES
): Promise<string[]> {
    // "_" est un joker de LIKE : on l'échappe pour comparer le préfixe tel quel.
    const patterns = prefixes.map(prefix => prefix.replace(/[\\%_]/g, "\\$&") + "%");
    const { rows } = await executor.query<{ name: string }>(
        `SELECT matviewname AS name
         FROM pg_matviews
         WHERE schemaname = current_schema() AND matviewname LIKE ANY($1::text[])
         ORDER BY matviewname`,
        [patterns]
    );
    return rows.map(row => row.name).filter(viewName => !registry[viewName]);
}

/** Commande à lancer pour remettre les vues à jour (vide si tout est à jour). */
export function fixCommands(checks: readonly ViewCheck[], removed: readonly string[] = []): string[] {
    const late = checks.some(check => check.status !== "up_to_date");
    // syncViews relit ce même état : supprime les vues retirées, crée les absentes
    // et recrée celles en retard, une transaction par domaine.
    return late || removed.length > 0 ? ["npx ts-node src/workflow/aggregat/job/syncViews.ts --yes"] : [];
}

const STATUS_LABELS: Record<ViewStatus, string> = {
    up_to_date: "à jour",
    stale: "en retard sur son .sql",
    unknown: "empreinte inconnue",
    missing: "absente",
};

async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    logger.info("==============================================");
    logger.info("  CHECK VIEWS — définition en base vs .sql du repo");
    logger.info("==============================================");

    const checks = await checkViews(writerPool, VIEW_REGISTRY);
    const late = checks.filter(check => check.status !== "up_to_date");
    const removed = await findRemovedViews(writerPool, VIEW_REGISTRY);

    logger.info(`${checks.length - late.length}/${checks.length} vue(s) à jour`);
    if (late.length === 0 && removed.length === 0) {
        logger.success("✅ Toutes les vues sont à jour de leur .sql");
        return;
    }

    for (const check of late) {
        logger.error(`✗ ${check.viewName} (domaine: ${check.domain}) : ${STATUS_LABELS[check.status]}`);
    }
    for (const viewName of removed) {
        logger.error(`✗ ${viewName} : retirée du registre, encore en base`);
    }
    if (late.some(check => check.status === "unknown")) {
        logger.info("Empreinte inconnue : vue créée avant l'enregistrement des empreintes (ou à la main). La recréer une fois l'initialise.");
    }
    logger.info("👉 Pour les remettre à jour :");
    fixCommands(late, removed).forEach(command => logger.info(`   ${command}`));
    process.exitCode = 1;
}

export { main };

if (require.main === module) {
    main()
        .catch(error => {
            console.error("[ERROR  ❌ ]:", error);
            process.exitCode = 1;
        })
        .finally(() => writerPool.end());
}
