import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { main as aggregateActeurs } from "./acteurs/aggregation";
import { main as aggregateGroupes } from "./groups/aggregation";
import { main as aggregateCalendar } from "./calendar/aggregation";
import { main as aggregateDeputes } from "./deputes/aggregation";
import { main as aggregateReunions } from "./reunions/aggregation";
import { main as aggregateDebats } from "./debats/aggregation";
import { main as aggregateScrutins } from "./scrutins/aggregation";
import { main as aggregatePresence } from "./presence/aggregation";
import { main as aggregateRemuneration } from "./remuneration/aggregation";
import { main as aggregateScore } from "./score/aggregation";
import { main as aggregateQuestions } from "./questions/aggregation";
import { main as aggregateAmendements } from "./amendements/aggregation";
import { main as aggregateDossiers } from "./dossiers/aggregation";
import { main as aggregateBadges } from "./badges/aggregation";

// ==============================================================================
// AGGREGATION ALL - REFRESH JOB
// Rafraîchit toutes les materialized views d'agrégation, domaine par domaine
// Port TS de trtAggregatCollecte.sh
// ==============================================================================

const DOMAINS: Array<{ label: string; run: () => Promise<void> }> = [
    { label: "acteurs", run: aggregateActeurs },
    { label: "groupes", run: aggregateGroupes },
    { label: "scrutins", run: aggregateScrutins },
    { label: "calendar", run: aggregateCalendar },
    { label: "deputes", run: aggregateDeputes },
    // Briques de la présence, puis la présence qui les consolide (ordre requis).
    { label: "reunions", run: aggregateReunions },
    { label: "debats", run: aggregateDebats },
    { label: "presence", run: aggregatePresence },
    { label: "remuneration", run: aggregateRemuneration },
    // Lit la présence.
    { label: "score", run: aggregateScore },
    { label: "questions", run: aggregateQuestions },
    { label: "amendements", run: aggregateAmendements },
    // Lit les débats et les amendements.
    { label: "dossiers", run: aggregateDossiers },
    // Lit la présence.
    { label: "badges", run: aggregateBadges },
];

async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);

    logger.info("==============================================");
    logger.info("🚀 Starting ALL aggregations");
    logger.info("==============================================");

    for (const domain of DOMAINS) {
        logger.info("");
        logger.info("==============================================");
        logger.info(`Running ${domain.label} aggregation`);
        logger.info("==============================================");
        await domain.run();
    }

    logger.info("");
    logger.info("==============================================");
    logger.success("🎉 All aggregations completed");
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
