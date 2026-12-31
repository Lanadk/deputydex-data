import { runAsCli, runDomainAggregation } from "../domainAggregation";

// ==============================================================================
// DOSSIERS AGGREGATION - CREATE JOB (ONE SHOT)
// Scrutins et débats de chaque dossier législatif.
// CREATE ... IF NOT EXISTS (vues + index) : idempotent, rejouable sans risque. Ne
// modifie PAS une vue déjà créée dont le .sql a changé : voir recreateView.ts.
// ==============================================================================

// Exportée pour aggregation.ts (refresh) et registry.ts (recreateView) : la seule
// liste des vues du domaine.
export const VIEWS = ["mv_dossiers_scrutins", "mv_dossiers_debats"];

export const main = (): Promise<void> => runDomainAggregation("create", "dossiers", VIEWS);

if (require.main === module) runAsCli(main);
