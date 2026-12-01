import { runAsCli, runDomainAggregation } from "../domainAggregation";
import { VIEWS } from "./aggregation-oneshot";

// ==============================================================================
// REMUNERATION AGGREGATION - REFRESH JOB
// Rafraîchit les vues du domaine remuneration, dans l'ordre de VIEWS (aggregation-oneshot.ts).
// ==============================================================================

export const main = (): Promise<void> => runDomainAggregation("refresh", "remuneration", VIEWS);

if (require.main === module) runAsCli(main);
