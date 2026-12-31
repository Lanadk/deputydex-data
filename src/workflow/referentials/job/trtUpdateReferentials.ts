import * as path from "path";
import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { PipelineJob, Step } from "../../_common/job/PipelineJob";

// ==============================================================================
// REFERENTIALS JOB
// Création/mise à jour de toutes les tables référentielles
// Port TS de trtUpdateReferentials.sh
// ==============================================================================

const repoRoot = path.resolve(__dirname, "../../../..");
const scriptsDir = path.join(repoRoot, "src", "sql", "scripts");

async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    const job = new PipelineJob(writerPool, logger);

    logger.info("==============================================");
    logger.info("🚀 Starting ALL REFERENTIALS creation");
    logger.info("==============================================");

    const steps: Step[] = [
        {
            kind: "sqlFile",
            label: "Creating organe type referentials table",
            path: path.join(scriptsDir, "mandats/referentials/ref_organe_type.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating scrutin type referentials table",
            path: path.join(scriptsDir, "scrutins/referentials/ref_scrutin_type.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating groups referentials table",
            path: path.join(scriptsDir, "groups/referentials/ref_groupes.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating groups fondation referentials table",
            path: path.join(scriptsDir, "groups/referentials/ref_groupes_fondation.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating acteurs photos referentials table",
            path: path.join(scriptsDir, "acteurs/referentials/ref_acteurs_photos.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating portraits referentials table",
            path: path.join(scriptsDir, "institutions/referentials/ref_portraits.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating presidential terms referentials table",
            path: path.join(scriptsDir, "institutions/referentials/ref_mandats_presidentiels.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating institutional events referentials table",
            path: path.join(scriptsDir, "institutions/referentials/ref_evenements_institutionnels.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating institutional functions definitions referentials table",
            path: path.join(scriptsDir, "institutions/referentials/ref_fonctions_definitions.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating parliamentary allowances referentials table",
            path: path.join(scriptsDir, "institutions/referentials/ref_indemnites_parlementaires.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating activity score themes referentials table",
            path: path.join(scriptsDir, "score/referentials/ref_score_themes.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating activity score scenarios referentials tables",
            path: path.join(scriptsDir, "score/referentials/ref_score_scenarios.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating presidential elections referentials table",
            path: path.join(scriptsDir, "presidentielles/referentials/ref_pres_elections.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating presidential themes referentials table",
            path: path.join(scriptsDir, "presidentielles/referentials/ref_pres_themes.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating presidential 2027 candidates referentials table",
            path: path.join(scriptsDir, "presidentielles/referentials/ref_pres_candidats_2027.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating presidential 2027 programmes referentials table",
            path: path.join(scriptsDir, "presidentielles/referentials/ref_pres_programmes_2027.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating presidential 2027 proposals referentials table",
            path: path.join(scriptsDir, "presidentielles/referentials/ref_pres_propositions_2027.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating deputy badges referentials table",
            path: path.join(scriptsDir, "badges/referentials/ref_deputes_badges.sql"),
        },
        {
            kind: "sqlFile",
            label: "Creating group badges referentials table",
            path: path.join(scriptsDir, "badges/referentials/ref_groupes_badges.sql"),
        },
        {
            kind: "sqlFile",
            label: "[VERIFY] Final row counts",
            path: path.join(scriptsDir, "_shared/verify_final_count_ref_tables.sql"),
        },
    ];

    await job.run(steps);

    logger.success("✅ REFERENTIALS DATA TABLES CREATED");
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
