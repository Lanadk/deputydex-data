import { runAsCli, runDomainAggregation } from "../domainAggregation";

// ==============================================================================
// BADGES AGGREGATION - CREATE JOB (ONE SHOT)
// Badges obtenus par les députés et leur date d'obtention, sur toutes les législatures couvertes (seuils :
// ref_deputes_badges, job referentials). Lit le domaine presence (mv_deputes_presence_jour) et les tables
// sources (scrutins, amendements, dossiers, débats) : à exécuter après presence.
// CREATE ... IF NOT EXISTS (vues + index) : idempotent, rejouable sans risque. Ne
// modifie PAS une vue déjà créée dont le .sql a changé : voir recreateView.ts.
// ==============================================================================

// Exportée pour aggregation.ts (refresh) et registry.ts (recreateView) : la seule
// liste des vues du domaine.
export const VIEWS = ["agg_deputes_badges", "agg_groupes_badges"];

export const main = (): Promise<void> => runDomainAggregation("create", "badges", VIEWS);

if (require.main === module) runAsCli(main);
