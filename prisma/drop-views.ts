import { prisma } from "./prisma";

async function main() {
    console.log('🗑️ Suppression des vues matérialisées...');

    await prisma.$executeRawUnsafe(`
     -- ACTEURS VIEWS
        DROP MATERIALIZED VIEW IF EXISTS agg_acteurs_stats_professions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_acteurs_stats_genre CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_acteurs_stats_age CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_acteurs_stats_geographie_election CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_acteurs_stats_geographie_naissance CASCADE;
        
     -- GROUPE VIEWS
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_effectifs_current CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_effectifs_legislature CASCADE;       
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_cohesion_mensuelle CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_cohesion_legislature CASCADE;        
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_couverture_scrutins CASCADE;        
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_participation_legislature CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_participation_mensuelle CASCADE;        
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_expression_votes CASCADE;       
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_votes_positions_politiques CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_votes_positions_comptables CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_votes_bilan CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_demographie_legislature CASCADE;        
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_stabilite CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_proximite_votes_legislature CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_proximite_votes_mensuelle CASCADE;     
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_professions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_professions_categories CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_professions_familles CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_fiche_infos CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_age CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_parite CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_cumul_mandats CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_geographie_election CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_geographie_dep_naissance CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_geographie_pays_naissance CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_stats_tranche_age CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS mv_groupes_presidents CASCADE;
     
     -- DEPUTES VIEWS
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_cards CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_stats_votes CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_stats_age CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_dossiers_contributions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_tendances_recentes CASCADE;
        
     -- DEBATS VIEWS
        DROP MATERIALIZED VIEW IF EXISTS agg_debats CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_debats CASCADE;
        
      -- AMENDEMENTS VIEWS
         DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_amendements CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS agg_groupes_amendements CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS agg_deputes_amendements CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_amendements_dossiers CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS agg_groupes_amendements_cosignatures CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS mv_amendements_liste CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS mv_amendements_volumes CASCADE;
         DROP MATERIALIZED VIEW IF EXISTS mv_amendements_issues CASCADE;

     -- DOSSIERS VIEWS
        DROP MATERIALIZED VIEW IF EXISTS mv_dossiers_scrutins CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS mv_dossiers_debats CASCADE;

     -- QUESTIONS VIEWS
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_questions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_questions_themes CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_questions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_questions_themes CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_questions_reponses CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_questions_ministeres CASCADE;
        
     -- CALENDAR ACTIVITY VIEWS
        DROP MATERIALIZED VIEW IF EXISTS agg_activity_calendar_mv CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_activity_calendar_details_mv CASCADE;
        
     -- ASSEMBLEE VIEWS
        DROP MATERIALIZED VIEW IF EXISTS mv_assemblee_presidents CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_stats_participation_legislature CASCADE;

     -- REMUNERATION VIEWS (les briques d'abord : CASCADE emporte les vues qui les lisent)
        DROP MATERIALIZED VIEW IF EXISTS mv_deputes_scrutins_solennels_sessions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS mv_deputes_remuneration_jour CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_remuneration_mensuelle CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_remuneration_sessions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_remuneration CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_groupes_remuneration CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_remuneration CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_remuneration_sessions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_remuneration_seuil CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS mv_deputes_scrutins_sessions CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_deputes_remuneration_simulation CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_assemblee_remuneration_simulation CASCADE;
        DROP MATERIALIZED VIEW IF EXISTS agg_methodologie_mesures CASCADE;
    `);

    console.log('✅ Vues matérialisées supprimées');
}

main()
    .catch((e) => {
        console.error('❌ Erreur:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
        process.exit(0);
    });