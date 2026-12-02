import { runAsCli, runDomainAggregation } from "../domainAggregation";

// ==============================================================================
// REMUNERATION AGGREGATION - CREATE JOB (ONE SHOT)
// Rémunération brute estimée des députés : barème ref_indemnites_parlementaires
// (job referentials), jours de mandat, fonctions rémunérées, retenues pour
// participation insuffisante aux scrutins solennels (art. 159) ; puis synthèses
// député, groupe et Assemblée ; enfin la simulation de cette retenue sur tous les
// scrutins publics. Lit mandats, scrutins, votes_deputes,
// acteurs_groupes : à exécuter après les imports et les référentiels.
// CREATE ... IF NOT EXISTS (vues + index) : idempotent, rejouable sans risque. Ne
// modifie PAS une vue déjà créée dont le .sql a changé : voir recreateView.ts.
// ==============================================================================

// Exportée pour aggregation.ts (refresh) et registry.ts (recreateView) : la seule
// liste des vues du domaine. L'ordre compte : une vue après celles qu'elle lit.
export const VIEWS = [
    "mv_deputes_scrutins_solennels_sessions",
    // Lisent mv_deputes_scrutins_solennels_sessions.
    "agg_assemblee_remuneration_seuil",
    "mv_deputes_remuneration_jour",
    "agg_deputes_remuneration_mensuelle",
    "agg_deputes_remuneration_sessions",
    "agg_deputes_remuneration",
    "agg_groupes_remuneration",
    // Lit agg_deputes_remuneration : après elle.
    "agg_assemblee_remuneration",
    // Lit agg_deputes_remuneration_sessions : après elle.
    "agg_assemblee_remuneration_sessions",
    // Simulation : participation à tous les scrutins publics, puis la retenue simulée
    // à côté de la réelle (lit agg_deputes_remuneration_sessions et mv_deputes_remuneration_jour).
    "mv_deputes_scrutins_sessions",
    "agg_deputes_remuneration_simulation",
    "agg_assemblee_remuneration_simulation",
];

export const main = (): Promise<void> => runDomainAggregation("create", "remuneration", VIEWS);

if (require.main === module) runAsCli(main);
