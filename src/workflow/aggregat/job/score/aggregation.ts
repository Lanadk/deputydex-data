import { runAsCli, runDomainAggregation } from "../domainAggregation";
import { VIEWS } from "./aggregation-oneshot";

// ==============================================================================
// SCORE AGGREGATION - REFRESH JOB
// Rafraîchit les vues du domaine score, dans l'ordre de VIEWS (aggregation-oneshot.ts).
// ==============================================================================

export const main = (): Promise<void> => runDomainAggregation("refresh", "score", VIEWS);

if (require.main === module) runAsCli(main);
