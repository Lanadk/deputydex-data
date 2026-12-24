import { runAsCli, runDomainAggregation } from "../domainAggregation";

// ==============================================================================
// AMENDEMENTS AGGREGATION - CREATE JOB (ONE SHOT)
// Amendements déposés et leur issue, par groupe, député et dossier.
// CREATE ... IF NOT EXISTS (vues + index) : idempotent, rejouable sans risque. Ne
// modifie PAS une vue déjà créée dont le .sql a changé : voir recreateView.ts.
// ==============================================================================

// Exportée pour aggregation.ts (refresh) et registry.ts (recreateView) : la seule
// liste des vues du domaine.
export const VIEWS = [
    // Lue par les vues suivantes : créée et rafraîchie avant elles.
    "mv_amendements_issues",
    "agg_assemblee_amendements",
    "agg_groupes_amendements",
    "agg_deputes_amendements",
    "agg_assemblee_amendements_dossiers",
    "agg_groupes_amendements_cosignatures",
];

export const main = (): Promise<void> => runDomainAggregation("create", "amendements", VIEWS);

if (require.main === module) runAsCli(main);
