import { runAsCli, runDomainAggregation } from "../domainAggregation";
import { VIEWS } from "./aggregation-oneshot";

// ==============================================================================
// AMENDEMENTS AGGREGATION - REFRESH JOB
// Rafraîchit les vues du domaine amendements.
// ==============================================================================

export const main = (): Promise<void> => runDomainAggregation("refresh", "amendements", VIEWS);

if (require.main === module) runAsCli(main);
