import { runAsCli, runDomainAggregation } from "../domainAggregation";
import { VIEWS } from "./aggregation-oneshot";

// ==============================================================================
// DOSSIERS AGGREGATION - REFRESH JOB
// Rafraîchit les vues du domaine dossiers.
// ==============================================================================

export const main = (): Promise<void> => runDomainAggregation("refresh", "dossiers", VIEWS);

if (require.main === module) runAsCli(main);
