import * as fs from "fs";
import * as path from "path";
import { Logger, LogLevel } from "../../../../utils/logger";
import { confirm } from "../../../../utils/confirm";
import { writerPool } from "../../../_common/infrastructure/db/pool";
import { PipelineJob, Step } from "../../../_common/job/PipelineJob";
import { legislaturesToImport } from "../../../_common/job/archiveSkip";

// ==============================================================================
// DEBATS IMPORT JOB
// Import des comptes rendus de séance (Syceron) parsés en JSON
// Raw → Snapshot → Final avec cleanup optionnel
// ==============================================================================

const repoRoot = path.resolve(__dirname, "../../../../..");
const srcDir = path.join(repoRoot, "src");
const rootDataDir = path.resolve(repoRoot, "..");

const SCHEMA_DIR = path.join(srcDir, "sql", "schema");
const SCRIPTS_DIR = path.join(srcDir, "sql", "scripts", "debats");
const TABLES_DIR = path.join(rootDataDir, "data", "parser", "tables");

/** Fichier parsé → table raw → projection snapshot. */
const TABLES: Array<{ label: string; file: string; rawTable: string; projection: string }> = [
    {
        label: "débats comptes rendus",
        file: "debatsComptesRendus.json",
        rawTable: "debats_comptes_rendus_raw",
        projection: "project_debats_comptes_rendus.sql",
    },
    {
        label: "débats points",
        file: "debatsPoints.json",
        rawTable: "debats_points_raw",
        projection: "project_debats_points.sql",
    },
    {
        label: "débats interventions",
        file: "debatsInterventions.json",
        rawTable: "debats_interventions_raw",
        projection: "project_debats_interventions.sql",
    },
    {
        label: "débats interventions orateurs",
        file: "debatsInterventionsOrateurs.json",
        rawTable: "debats_interventions_orateurs_raw",
        projection: "project_debats_interventions_orateurs.sql",
    },
];

async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    const job = new PipelineJob(writerPool, logger);
    const autoCleanup = process.argv.includes("--auto-cleanup");

    if (!fs.existsSync(SCHEMA_DIR) || !fs.existsSync(TABLES_DIR)) {
        logger.error(`Missing directory: ${!fs.existsSync(SCHEMA_DIR) ? SCHEMA_DIR : TABLES_DIR}`);
        process.exit(1);
    }

    logger.info("==============================================");
    logger.info("  DEBATS IMPORT JOB");
    logger.info("==============================================");

    const steps: Step[] = [
        { kind: "sqlFile", label: "[SCHEMA] Import schema", path: path.join(SCHEMA_DIR, "debats.schema.sql") },
    ];

    const legislatures = await legislaturesToImport(TABLES_DIR, "debats", logger);

    for (const legislature of legislatures) {
        const dir = path.join(TABLES_DIR, legislature);

        for (const table of TABLES) {
            steps.push({
                kind: "importRaw",
                label: `[RAW ${legislature}] ${table.label}`,
                jsonFile: path.join(dir, table.file),
                rawTable: table.rawTable,
                projectionSqlFile: path.join(SCRIPTS_DIR, "projections", table.projection),
            });
        }
    }

    steps.push({
        kind: "sqlFile",
        label: "[SYNC] Snapshot → Final",
        path: path.join(SCRIPTS_DIR, "sync/sync_snapshot_to_final.sql"),
    });

    await job.run(steps);

    await job.run([
        {
            kind: "sqlFile",
            label: "[CLEANUP] Drop snapshots",
            path: path.join(SCRIPTS_DIR, "cleanup/drop_snapshots_tables.sql"),
        },
    ]);

    const dropRaw = autoCleanup || (await confirm("Drop raw tables? (y/n) "));
    if (dropRaw) {
        await job.run([
            {
                kind: "sqlFile",
                label: "[CLEANUP] Drop raw tables",
                path: path.join(SCRIPTS_DIR, "cleanup/drop_raw_tables.sql"),
            },
        ]);
    } else {
        logger.info("⏭️  [CLEANUP] Raw tables kept");
    }

    await job.run([
        { kind: "sqlFile", label: "[VERIFY] Final row counts", path: path.join(SCRIPTS_DIR, "verify/final_counts.sql") },
    ]);

    logger.success("✅ IMPORT COMPLETED");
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
