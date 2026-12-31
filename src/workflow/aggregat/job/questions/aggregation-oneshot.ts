import { runAsCli, runDomainAggregation } from "../domainAggregation";

// ==============================================================================
// QUESTIONS AGGREGATION - CREATE JOB (ONE SHOT)
// Questions des députés : volumes par type et thèmes interrogés.
// CREATE ... IF NOT EXISTS (vues + index) : idempotent, rejouable sans risque. Ne
// modifie PAS une vue déjà créée dont le .sql a changé : voir recreateView.ts.
// ==============================================================================

// Exportée pour aggregation.ts (refresh) et registry.ts (recreateView) : la seule
// liste des vues du domaine.
export const VIEWS = [
    "agg_deputes_questions",
    "agg_deputes_questions_themes",
    "agg_assemblee_questions",
    "agg_assemblee_questions_themes",
    "agg_assemblee_questions_reponses",
    "agg_assemblee_questions_ministeres",
    "agg_groupes_questions",
];

export const main = (): Promise<void> => runDomainAggregation("create", "questions", VIEWS);

if (require.main === module) runAsCli(main);