import { Pool } from "pg";
import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { revalidateFrontCacheFromEnv } from "../../_common/job/revalidateFrontCache";
import { VIEW_REGISTRY, ViewEntry } from "../registry";
import { checkViews, findRemovedViews, MANAGED_VIEW_PREFIXES, ViewCheck } from "./checkViews";
import { recreateViews } from "./recreateView";

// ==============================================================================
// SYNC VIEWS — ALIGNER LES VUES MATÉRIALISÉES DE LA BASE SUR LE REPO
// ==============================================================================
// Une seule commande pour appliquer en base tous les changements de vues d'un
// déploiement (lancée par le déploiement de l'ETL, deputydex-infrastructure > deploy-etl-sql) :
//   1. supprime les vues agg_*/mv_* retirées du registre (leur .sql a été
//      supprimé). DROP sans CASCADE : si une vue en dépend encore, tout est
//      annulé et le job échoue au lieu d'emporter des vues en silence ;
//   2. crée les vues absentes et recrée celles en retard sur leur .sql (ou
//      d'empreinte inconnue), domaine par domaine dans l'ordre du registre, une
//      transaction par domaine (recreateViews : DROP CASCADE + CREATE, avec les
//      vues emportées par le CASCADE) ;
//   3. vide le cache du front si quelque chose a changé.
// Ne touche pas aux vues à jour. Sans changement, ne fait rien : on peut le
// relancer à chaque déploiement. Ne rafraîchit pas les données des vues
// existantes (c'est le refresh quotidien), mais une vue créée ou recréée part
// des données du moment.
//
// ⚠️ DESTRUCTIF : sans --yes, liste ce qu'il ferait et s'arrête (dry-run).
//
// Usage : npx ts-node src/workflow/aggregat/job/syncViews.ts [--yes]
// ==============================================================================

export interface SyncResult {
    dropped: string[];
    recreated: string[];
}

const needsSync = (check: ViewCheck) => check.status !== "up_to_date";

/** Ce que syncViews ferait : vues à supprimer, vues à créer ou recréer. */
export async function planSync(
    pool: Pool,
    registry: Record<string, ViewEntry>,
    prefixes: readonly string[] = MANAGED_VIEW_PREFIXES
): Promise<{ removed: string[]; late: ViewCheck[] }> {
    const removed = await findRemovedViews(pool, registry, prefixes);
    const late = (await checkViews(pool, registry)).filter(needsSync);
    return { removed, late };
}

/** Supprime les vues retirées, en une transaction (sans CASCADE). */
export async function dropRemovedViews(pool: Pool, viewNames: readonly string[], logger: Logger): Promise<void> {
    if (viewNames.length === 0) return;
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        for (const viewName of viewNames) {
            logger.info(`▶ DROP MATERIALIZED VIEW IF EXISTS ${viewName} (retirée du registre)...`);
            await client.query(`DROP MATERIALIZED VIEW IF EXISTS "${viewName.replace(/"/g, '""')}";`);
        }
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

/** Applique le plan : suppressions, puis créations/recréations domaine par domaine. */
export async function syncViews(
    pool: Pool,
    registry: Record<string, ViewEntry>,
    logger: Logger,
    prefixes: readonly string[] = MANAGED_VIEW_PREFIXES
): Promise<SyncResult> {
    const { removed, late } = await planSync(pool, registry, prefixes);
    await dropRemovedViews(pool, removed, logger);

    const recreated: string[] = [];
    const domains = [...new Set(late.map(check => check.domain))];
    for (const [index, domain] of domains.entries()) {
        // État relu avant chaque domaine : une vue déjà recréée par le CASCADE
        // d'un domaine précédent est sautée.
        const todo = (await checkViews(pool, registry))
            .filter(check => check.domain === domain && needsSync(check))
            .map(check => check.viewName);
        logger.info(`▶ [${index + 1}/${domains.length}] ${domain}`);
        if (todo.length === 0) {
            logger.info("  déjà recréées par le CASCADE d'un domaine précédent");
            continue;
        }
        const startedAt = Date.now();
        const done = await recreateViews(pool, registry, todo, logger);
        const duration = Math.round((Date.now() - startedAt) / 1000);
        logger.success(`✓ ${domain} : ${done.length} vue(s) créée(s) ou recréée(s) en ${duration}s (${done.join(", ")})`);
        recreated.push(...done);
    }
    return { dropped: removed, recreated };
}

const STATUS_ACTIONS: Record<ViewCheck["status"], string> = {
    up_to_date: "à jour",
    stale: "recréée (en retard sur son .sql)",
    unknown: "recréée (empreinte inconnue)",
    missing: "créée (absente)",
};

async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    const confirmed = process.argv.slice(2).includes("--yes");

    logger.info("==============================================");
    logger.info("  SYNC VIEWS — base alignée sur les .sql du repo");
    logger.info("==============================================");

    const { removed, late } = await planSync(writerPool, VIEW_REGISTRY);
    if (removed.length === 0 && late.length === 0) {
        logger.success("✅ Toutes les vues sont à jour de leur .sql : rien à faire");
        return;
    }

    removed.forEach(viewName => logger.info(`  - ${viewName} : supprimée (retirée du registre)`));
    late.forEach(check => logger.info(`  - ${check.viewName} (domaine: ${check.domain}) : ${STATUS_ACTIONS[check.status]}`));

    if (!confirmed) {
        logger.warn("Dry-run (pas de --yes) : aucune action effectuée. Relancer avec --yes pour confirmer.");
        return;
    }

    const result = await syncViews(writerPool, VIEW_REGISTRY, logger);
    logger.success(`✓ ${result.dropped.length} vue(s) supprimée(s), ${result.recreated.length} vue(s) créée(s) ou recréée(s)`);

    if (!(await revalidateFrontCacheFromEnv(logger))) {
        process.exitCode = 1;
    }
    logger.info("==============================================");
    logger.success("🎉 Sync completed");
    logger.info("==============================================");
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
