import { Pool } from "pg";
import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { runSqlFile } from "../../_common/infrastructure/db/sqlRunner";
import { fileFingerprint, readViewStates, stampView } from "../../_common/infrastructure/db/viewFingerprint";
import { revalidateFrontCacheFromEnv } from "../../_common/job/revalidateFrontCache";
import { VIEW_REGISTRY, ViewEntry } from "../registry";
import { checkViews, ViewCheck } from "./checkViews";

// ==============================================================================
// RECREATE VIEW(S) — DROP + CREATE À LA DEMANDE
// ==============================================================================
// aggregation-oneshot.ts (CREATE ... IF NOT EXISTS) ignore silencieusement une
// vue déjà créée, et aggregation.ts (REFRESH) ne fait que rejouer les données de
// la définition EXISTANTE : ni l'un ni l'autre ne propage un changement de
// définition SQL sur une vue déjà en prod. Voir aggregat/repo.md > "⚠️ Attention".
// checkViews.ts liste les vues à recréer et donne la commande.
//
// Dans une seule transaction :
//   1. DROP ... CASCADE de chaque vue nommée ;
//   2. recréation, dans l'ordre du registre, des vues nommées ET des vues du
//      registre emportées par le CASCADE (une vue qui lit une vue recréée) ;
//   3. enregistrement de l'empreinte du .sql sur chaque vue recréée.
// Une erreur annule tout : la base garde les anciennes vues. Pendant la
// transaction, les lectures du front sur ces vues attendent au lieu d'échouer.
// Ensuite, le cache du front est vidé (sinon il sert les anciennes réponses
// jusqu'à un jour).
//
// ⚠️ DESTRUCTIF : le CASCADE peut aussi emporter des objets hors registre (vue
// créée à la main...), qui ne sont pas recréés. Sans --yes, le job liste ce
// qu'il ferait et s'arrête (dry-run) : il faut relancer avec --yes pour
// confirmer.
//
// Usage : npx ts-node src/workflow/aggregat/job/recreateView.ts <vue> [<vue> ...] --yes
//         npx ts-node src/workflow/aggregat/job/recreateView.ts --stale --yes
//           (toutes les vues signalées par checkViews, une transaction par domaine)
// ==============================================================================

/**
 * DROP CASCADE + recréation des vues `targets` et des vues du registre emportées
 * par le CASCADE, en une transaction. Renvoie les vues recréées, dans l'ordre.
 */
export async function recreateViews(
    pool: Pool,
    registry: Record<string, ViewEntry>,
    targets: readonly string[],
    logger: Logger
): Promise<string[]> {
    const registered = Object.keys(registry);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const before = await readViewStates(client, registered);

        for (const viewName of targets) {
            logger.info(`▶ DROP MATERIALIZED VIEW IF EXISTS ${viewName} CASCADE...`);
            await client.query(`DROP MATERIALIZED VIEW IF EXISTS ${viewName} CASCADE;`);
        }

        const after = await readViewStates(client, registered);
        const recreated: string[] = [];
        for (const viewName of registered) {
            if (after.get(viewName)?.exists) continue;
            const isTarget = targets.includes(viewName);
            // Une vue déjà absente avant le DROP n'est pas de notre ressort (le one-shot la crée).
            if (!isTarget && !before.get(viewName)?.exists) continue;

            const { sqlPath } = registry[viewName];
            logger.info(isTarget
                ? `▶ Recreating ${viewName} from ${sqlPath}...`
                : `▶ Recreating ${viewName} (emportée par le CASCADE) from ${sqlPath}...`);
            await runSqlFile(client, sqlPath);
            await stampView(client, viewName, fileFingerprint(sqlPath));
            recreated.push(viewName);
        }

        await client.query("COMMIT");
        return recreated;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    const args = process.argv.slice(2);
    const confirmed = args.includes("--yes");
    const stale = args.includes("--stale");
    const viewNames = args.filter(arg => arg !== "--yes" && arg !== "--stale");

    if (stale) {
        if (viewNames.length > 0) {
            logger.error("--stale recrée les vues signalées par checkViews : ne pas nommer de vue en plus.");
            process.exitCode = 1;
            return;
        }
        await recreateStaleViews(logger, confirmed);
        return;
    }

    if (viewNames.length === 0) {
        logger.error("Usage: recreateView.ts <viewName> [<viewName> ...] --yes   |   recreateView.ts --stale --yes");
        logger.info(`Vues connues : ${Object.keys(VIEW_REGISTRY).sort((a, b) => a.localeCompare(b)).join(", ")}`);
        process.exitCode = 1;
        return;
    }

    const unknown = viewNames.filter(viewName => !VIEW_REGISTRY[viewName]);
    if (unknown.length > 0) {
        logger.error(`Vue(s) inconnue(s) du registre : ${unknown.join(", ")}`);
        logger.info(`Vues connues : ${Object.keys(VIEW_REGISTRY).sort((a, b) => a.localeCompare(b)).join(", ")}`);
        process.exitCode = 1;
        return;
    }

    logger.info("==============================================");
    logger.info("⚠️  RECREATE VIEW(S) — DROP CASCADE + CREATE");
    logger.info("==============================================");
    viewNames.forEach(viewName => logger.info(`  - ${viewName} (domaine: ${VIEW_REGISTRY[viewName].domain})`));

    if (!confirmed) {
        logger.warn("Dry-run (pas de --yes) : aucune action effectuée. Relancer avec --yes pour confirmer le DROP.");
        return;
    }

    const recreated = await recreateViews(writerPool, VIEW_REGISTRY, viewNames, logger);
    recreated.forEach(viewName => logger.success(`✓ ${viewName} recreated`));

    await finish(logger);
}

const needsRecreate = (check: ViewCheck) => check.status === "stale" || check.status === "unknown";

/**
 * --stale : recrée les vues que checkViews signale en retard ou d'empreinte
 * inconnue, domaine par domaine dans l'ordre du registre (une transaction par
 * domaine, pour ne pas bloquer les lectures du front sur toutes les vues à la
 * fois). Avant chaque domaine, l'état est relu : une vue déjà recréée par le
 * CASCADE d'un domaine précédent est sautée. Les vues absentes relèvent du
 * one-shot.
 */
async function recreateStaleViews(logger: Logger, confirmed: boolean): Promise<void> {
    const checks = await checkViews(writerPool, VIEW_REGISTRY);
    const late = checks.filter(needsRecreate);
    const missing = checks.filter(check => check.status === "missing");
    if (missing.length > 0) {
        logger.warn(`${missing.length} vue(s) absente(s), non traitée(s) ici : trtAggregatCollecte-oneshot.ts les crée.`);
    }
    if (late.length === 0) {
        logger.success("✅ Aucune vue en retard ni d'empreinte inconnue : rien à recréer");
        return;
    }

    const domains = [...new Set(late.map(check => check.domain))];
    logger.info("==============================================");
    logger.info(`⚠️  RECREATE --stale — ${late.length} vue(s), ${domains.length} domaine(s), DROP CASCADE + CREATE`);
    logger.info("==============================================");
    for (const domain of domains) {
        logger.info(`  ${domain} : ${late.filter(check => check.domain === domain).map(check => check.viewName).join(", ")}`);
    }

    if (!confirmed) {
        logger.warn("Dry-run (pas de --yes) : aucune action effectuée. Relancer avec --yes pour confirmer le DROP.");
        return;
    }

    for (const [index, domain] of domains.entries()) {
        const todo = (await checkViews(writerPool, VIEW_REGISTRY))
            .filter(check => check.domain === domain && needsRecreate(check))
            .map(check => check.viewName);
        logger.info(`▶ [${index + 1}/${domains.length}] ${domain}`);
        if (todo.length === 0) {
            logger.info("  déjà recréées par le CASCADE d'un domaine précédent");
            continue;
        }
        const startedAt = Date.now();
        const recreated = await recreateViews(writerPool, VIEW_REGISTRY, todo, logger);
        const duration = Math.round((Date.now() - startedAt) / 1000);
        logger.success(`✓ ${domain} : ${recreated.length} vue(s) recréée(s) en ${duration}s (${recreated.join(", ")})`);
    }

    await finish(logger);
}

async function finish(logger: Logger): Promise<void> {
    if (!(await revalidateFrontCacheFromEnv(logger))) {
        process.exitCode = 1;
    }

    logger.info("==============================================");
    logger.success("🎉 Recreate completed");
    logger.info("👉 Le prochain passage du refresh (aggregation.ts / cron) rafraîchira ses données normalement.");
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
