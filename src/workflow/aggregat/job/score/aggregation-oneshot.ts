import { runAsCli, runDomainAggregation } from "../domainAggregation";

// ==============================================================================
// SCORE AGGREGATION - CREATE JOB (ONE SHOT)
// Score d'activité des députés et des groupes, de 0 à 100 : rang centile par thème parmi les députés de la
// législature, puis rang centile de la moyenne pondérée des thèmes (thèmes, poids et seuils : ref_score_themes,
// job referentials). Lit les domaines presence (agg_deputes_presence, mv_deputes_presence_jour) et les tables
// sources (scrutins, questions, amendements, rapporteurs) : à exécuter après presence.
// CREATE ... IF NOT EXISTS (vues + index) : idempotent, rejouable sans risque. Ne
// modifie PAS une vue déjà créée dont le .sql a changé : voir recreateView.ts.
// ==============================================================================

// Exportée pour aggregation.ts (refresh) et registry.ts (recreateView) : la seule
// liste des vues du domaine. L'ordre compte : une vue après celles qu'elle lit.
export const VIEWS = [
    "mv_deputes_score_valeurs",
    "agg_deputes_score_themes",
    "agg_deputes_score",
    "agg_groupes_score_themes",
    "agg_groupes_score",
];

export const main = (): Promise<void> => runDomainAggregation("create", "score", VIEWS);

if (require.main === module) runAsCli(main);
