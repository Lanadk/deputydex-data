import { runAsCli, runDomainAggregation } from "../domainAggregation";
import { VIEWS } from "./aggregation-oneshot";

// ==============================================================================
// BADGES AGGREGATION - REFRESH JOB
// Rafraîchit les vues du domaine badges : chaque jour, les badges sont recalculés depuis tout l'historique.
// ==============================================================================

export const main = (): Promise<void> => runDomainAggregation("refresh", "badges", VIEWS);

if (require.main === module) runAsCli(main);
