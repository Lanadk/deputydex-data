import { runAsCli, runDomainAggregation } from "../domainAggregation";
import { VIEWS } from "./aggregation-oneshot";

// ==============================================================================
// QUESTIONS AGGREGATION - REFRESH JOB
// Rafraîchit les vues du domaine questions.
// ==============================================================================

export const main = (): Promise<void> => runDomainAggregation("refresh", "questions", VIEWS);

if (require.main === module) runAsCli(main);