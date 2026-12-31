import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { main as aggregateActeurs } from "./acteurs/aggregation-oneshot";
import { main as aggregateGroupes } from "./groups/aggregation-oneshot";
import { main as aggregateCalendar } from "./calendar/aggregation-oneshot";
import { main as aggregateDeputes } from "./deputes/aggregation-oneshot";
import { main as aggregateReunions } from "./reunions/aggregation-oneshot";
import { main as aggregateDebats } from "./debats/aggregation-oneshot";
import { main as aggregateScrutins } from "./scrutins/aggregation-oneshot";
import { main as aggregatePresence } from "./presence/aggregation-oneshot";
import { main as aggregateRemuneration } from "./remuneration/aggregation-oneshot";
import { main as aggregateScore } from "./score/aggregation-oneshot";
import { main as aggregateQuestions } from "./questions/aggregation-oneshot";
import { main as aggregateAmendements } from "./amendements/aggregation-oneshot";
import { main as aggregateDossiers } from "./dossiers/aggregation-oneshot";
import { main as aggregateBadges } from "./badges/aggregation-oneshot";

// ==============================================================================
// AGGREGATION ALL - CREATE JOB (ONE SHOT)
// Création initiale de toutes les materialized views d'agrégation
// À lancer une seule fois lors du premier déploiement
// Port TS de trtAggregatCollecte-oneshot.sh
// ==============================================================================

const DOMAINS: Array<{ label: string; run: () => Promise<void> }> = [
    { label: "acteurs", run: aggregateActeurs },
    { label: "groupes", run: aggregateGroupes },
    // Avant calendar, deputes et badges, qui lisent ses vues.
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
    logger.info("🚀 Starting ALL aggregations ONE SHOT");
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
