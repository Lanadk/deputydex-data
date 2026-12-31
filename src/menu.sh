#!/usr/bin/env bash
set -e

# Comme le cron (umask 002) : fichiers et dossiers créés en écriture pour le
# groupe, pour qu'un run manuel (deployer) et le cron (app user) puissent
# chacun remplacer ce que l'autre a téléchargé dans data/.
umask 002

# ts-node du projet (node_modules), comme le cron : jamais téléchargé à la volée.
TS_NODE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/node_modules/.bin/ts-node"

# Recherche : script déployé par deputydex-infrastructure (rôle deploy-search), à côté de ce
# repo. Il dit si l'indexation peut tourner et ne la lance que si oui.
SEARCH_SYNC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/search/search-sync.sh"

# Un NON ou un échec ne doit pas fermer le menu (set -e).
run_search() {
    if [ ! -x "$SEARCH_SYNC" ]; then
        echo "⚠️  Recherche non installée sur cette machine ($SEARCH_SYNC)."
        return 0
    fi
    "$SEARCH_SYNC" "$@" || echo "⚠️  Recherche : code $?"
}

# ==============================================================================
# DEPUTYDEX - MAIN MENU
# ==============================================================================

# ==============================================================================
# FUNCTIONS
# ==============================================================================

# -- Download ------------------------------------------------------------------
run_download_all()              { "$TS_NODE" ./workflow/download/job/trtCollecteData.ts; }

# -- Archives closes ------------------------------------------------------------
# Après un parsing et un import complets (FORCE_REIMPORT=1 pour les retraiter).
run_mark_archives_imported()    { "$TS_NODE" ./workflow/_common/job/markArchivesImported.ts; }

# -- Parser --------------------------------------------------------------------
run_parser_all()                { "$TS_NODE" ./workflow/parser/job/trtCheckCollecte.ts; }
run_parser_acteurs()            { "$TS_NODE" ./workflow/parser/job/unit-parser/parseActeurs.ts; }
run_parser_scrutins()           { "$TS_NODE" ./workflow/parser/job/unit-parser/parseScrutins.ts; }
run_parser_amendements()        { "$TS_NODE" ./workflow/parser/job/unit-parser/parseAmendements.ts; }
run_parser_dossiers()           { "$TS_NODE" ./workflow/parser/job/unit-parser/parseDossiers.ts; }
run_parser_documents()          { "$TS_NODE" ./workflow/parser/job/unit-parser/parseDocuments.ts; }
run_parser_reunions()           { "$TS_NODE" ./workflow/parser/job/unit-parser/parseReunions.ts; }
run_parser_questions()          { "$TS_NODE" ./workflow/parser/job/unit-parser/parseQuestions.ts; }
run_parser_debats()             { "$TS_NODE" ./workflow/parser/job/unit-parser/parseDebats.ts; }

# -- Import --------------------------------------------------------------------
run_import_all()                { "$TS_NODE" ./workflow/import/job/trtImportCollecte.ts "$1"; }
run_import_acteurs()            { "$TS_NODE" ./workflow/import/job/unit-import/importActeurs.ts; }
run_import_scrutins()           { "$TS_NODE" ./workflow/import/job/unit-import/importScrutins.ts; }
run_import_mandats()            { "$TS_NODE" ./workflow/import/job/unit-import/importMandats.ts; }
run_import_amendements()        { "$TS_NODE" ./workflow/import/job/unit-import/importAmendements.ts; }
run_import_dossiers()           { "$TS_NODE" ./workflow/import/job/unit-import/importDossiers.ts; }
run_import_documents()          { "$TS_NODE" ./workflow/import/job/unit-import/importDocuments.ts; }
run_import_reunions()           { "$TS_NODE" ./workflow/import/job/unit-import/importReunions.ts; }
run_import_questions()          { "$TS_NODE" ./workflow/import/job/unit-import/importQuestions.ts; }
run_import_debats()             { "$TS_NODE" ./workflow/import/job/unit-import/importDebats.ts; }

# -- Aggregation ---------------------------------------------------------------
run_aggregate_all_one_shot()      { "$TS_NODE" ./workflow/aggregat/job/trtAggregatCollecte-oneshot.ts; }
run_aggregate_all_refresh()       { "$TS_NODE" ./workflow/aggregat/job/trtAggregatCollecte.ts; }
run_aggregate_acteurs_one_shot()  { "$TS_NODE" ./workflow/aggregat/job/acteurs/aggregation-oneshot.ts; }
run_aggregate_acteurs_refresh()   { "$TS_NODE" ./workflow/aggregat/job/acteurs/aggregation.ts; }
run_aggregate_groupes_one_shot()  { "$TS_NODE" ./workflow/aggregat/job/groups/aggregation-oneshot.ts; }
run_aggregate_groupes_refresh()   { "$TS_NODE" ./workflow/aggregat/job/groups/aggregation.ts; }
run_aggregate_calendar_one_shot() { "$TS_NODE" ./workflow/aggregat/job/calendar/aggregation-oneshot.ts; }
run_aggregate_calendar_refresh()  { "$TS_NODE" ./workflow/aggregat/job/calendar/aggregation.ts; }
run_aggregate_deputes_one_shot()  { "$TS_NODE" ./workflow/aggregat/job/deputes/aggregation-oneshot.ts; }
run_aggregate_deputes_refresh()   { "$TS_NODE" ./workflow/aggregat/job/deputes/aggregation.ts; }
run_aggregate_remuneration_one_shot() { "$TS_NODE" ./workflow/aggregat/job/remuneration/aggregation-oneshot.ts; }
run_aggregate_remuneration_refresh()  { "$TS_NODE" ./workflow/aggregat/job/remuneration/aggregation.ts; }
# Score : lit la présence, à jour avant lui.
run_aggregate_score_one_shot()    { "$TS_NODE" ./workflow/aggregat/job/score/aggregation-oneshot.ts; }
run_aggregate_score_refresh()     { "$TS_NODE" ./workflow/aggregat/job/score/aggregation.ts; }
# Présence : les briques (reunions, debats, scrutins) puis leur consolidation (presence), dans cet ordre.
# Arrêt au premier échec : la présence ne doit pas être (re)calculée sur une brique en échec.
run_aggregate_presence_refresh() {
    for domain in reunions debats scrutins presence; do
        "$TS_NODE" "./workflow/aggregat/job/$domain/aggregation.ts" || return 1
    done
}
run_aggregate_presence_one_shot() {
    for domain in reunions debats scrutins presence; do
        "$TS_NODE" "./workflow/aggregat/job/$domain/aggregation-oneshot.ts" || return 1
    done
}

# DROP + recréation à la demande d'une/plusieurs vue(s) déjà créée(s) — seul
# moyen de propager un changement de définition SQL sur une vue existante (ni
# le one-shot ni le refresh ne le font, voir aggregat/repo.md). Destructif :
# demande une confirmation explicite avant de passer --yes au job.
run_aggregate_recreate_view() {
    read -p "Nom(s) de vue(s) à recréer (séparés par un espace) : " views
    if [[ -z "$views" ]]; then
        echo "⚠️  Aucune vue saisie, annulé."
        return
    fi
    echo "⚠️  Ceci va DROP (CASCADE) puis recréer : $views"
    read -p "Confirmer ? (y/N) : " confirm
    if [[ "$confirm" == "y" || "$confirm" == "Y" ]]; then
        "$TS_NODE" ./workflow/aggregat/job/recreateView.ts $views --yes
    else
        echo "Annulé."
    fi
}

# Liste les vues en base dont la définition est en retard sur leur .sql (lecture
# seule), ou retirées du registre, avec la commande syncViews.ts à lancer.
# checkViews sort en code 1 dès qu'une vue est à reprendre : sans le `||`,
# `set -e` fermerait le menu juste après le rapport.
run_aggregate_check_views() {
    "$TS_NODE" ./workflow/aggregat/job/checkViews.ts \
        || echo "⚠️  Des vues sont à remettre à jour : s) Sync Views ou r) Recreate Stale Views."
}

# Recrée seulement les vues en retard sur leur .sql ou d'empreinte inconnue
# (ni création des absentes, ni suppression des retirées : c'est syncViews).
# Affiche d'abord le dry-run, puis demande confirmation avant de passer --yes.
run_aggregate_recreate_stale() {
    "$TS_NODE" ./workflow/aggregat/job/recreateView.ts --stale || return
    read -p "Recréer ces vues (DROP CASCADE + CREATE) ? (y/N) : " confirm
    if [[ "$confirm" == "y" || "$confirm" == "Y" ]]; then
        "$TS_NODE" ./workflow/aggregat/job/recreateView.ts --stale --yes
    else
        echo "Annulé."
    fi
}

# Aligne la base sur le repo : supprime les vues retirées, crée les absentes,
# recrée celles en retard (voir aggregat/repo.md). Affiche d'abord le dry-run,
# puis demande confirmation avant de passer --yes.
run_aggregate_sync_views() {
    "$TS_NODE" ./workflow/aggregat/job/syncViews.ts || return
    read -p "Appliquer ? (y/N) : " confirm
    if [[ "$confirm" == "y" || "$confirm" == "Y" ]]; then
        "$TS_NODE" ./workflow/aggregat/job/syncViews.ts --yes
    else
        echo "Annulé."
    fi
}

run_aggregate_questions_one_shot() { "$TS_NODE" ./workflow/aggregat/job/questions/aggregation-oneshot.ts; }
run_aggregate_questions_refresh()  { "$TS_NODE" ./workflow/aggregat/job/questions/aggregation.ts; }

# -- Cache du front --------------------------------------------------------------
# Vide le cache serveur du front, puis le préchauffe (configuration : .env
# déployé par deputydex-infrastructure ; sans configuration, l'étape est ignorée).
run_front_cache_revalidate()    { "$TS_NODE" ./workflow/_common/job/revalidateFrontCache.ts || echo "⚠️  Le front n'a pas vidé son cache (voir ci-dessus)."; }
run_front_cache_warm()          { "$TS_NODE" ./workflow/_common/job/warmFrontCache.ts; }

# -- Referentiels  ---------------------------------------------------------------
run_update_all_referentials_tables() { "$TS_NODE" ./workflow/referentials/job/trtUpdateReferentials.ts; }

# -- Enrichment  ---------------------------------------------------------------
run_all_enrichment_tables() { "$TS_NODE" ./workflow/enrichment/job/trtEnrichmentCollecte.ts; }

# -- Dataset update monitoring  ---------------------------------------------------------------
run_monitor_dataset_update() { "$TS_NODE" ./workflow/_common/job/logDatasetUpdate.ts; }

# ==============================================================================
# WORKFLOWS
# ==============================================================================

workflow_init() {
    echo "🚀 Running INIT Workflow (Download + Parser + Import + Ref CREATION + Enrichment + Aggregate CREATION)..."
    run_download_all
    run_parser_all
    run_import_all --auto-cleanup
    run_mark_archives_imported
    run_update_all_referentials_tables
    run_all_enrichment_tables
    run_aggregate_all_one_shot

    run_monitor_dataset_update
    echo "✅ Init Workflow completed"
}

workflow_update() {
    echo "🔄 Running UPDATE Workflow (Download + Parser + Import + Ref UPDATE + Enrichment + Aggregate UPDATE)..."
    run_download_all
    run_parser_all
    run_import_all --auto-cleanup
    run_mark_archives_imported
    run_update_all_referentials_tables
    run_all_enrichment_tables
    run_aggregate_all_refresh

    run_monitor_dataset_update
    echo "✅ Update Workflow completed"
}

# ==============================================================================
# SUB MENUS
# ==============================================================================

download_menu() {
    while true; do
        echo "=============================================="
        echo "  DOWNLOAD JOBS"
        echo "=============================================="
        echo ""
        echo "1) Download All"
        echo "0) Back"
        echo ""
        echo "=============================================="
        read -p "Select an option: " option

        case $option in
            1) run_download_all ;;
            0) return ;;
            *) echo "⚠️  Invalid option, please try again." ;;
        esac
    done
}

parser_menu() {
    while true; do
        echo "=============================================="
        echo "  PARSER JOBS"
        echo "=============================================="
        echo ""
        echo "1) Parse All"
        echo "2) Parse Acteurs"
        echo "3) Parse Scrutins"
        echo "4) Parse Amendements"
        echo "5) Parse Dossiers"
        echo "6) Parse Documents"
        echo "7) Parse Réunions"
        echo "8) Parse Questions"
        echo "9) Parse Débats"
        echo "0) Back"
        echo ""
        echo "=============================================="
        read -p "Select an option: " option

        case $option in
            1) run_parser_all ;;
            2) run_parser_acteurs ;;
            3) run_parser_scrutins ;;
            4) run_parser_amendements ;;
            5) run_parser_dossiers ;;
            6) run_parser_documents ;;
            7) run_parser_reunions ;;
            8) run_parser_questions ;;
            9) run_parser_debats ;;
            0) return ;;
            *) echo "⚠️  Invalid option, please try again." ;;
        esac
    done
}

import_menu() {
    while true; do
        echo "=============================================="
        echo "  IMPORT JOBS"
        echo "=============================================="
        echo ""
        echo "1) Import All"
        echo "2) Import Acteurs"
        echo "3) Import Scrutins"
        echo "4) Import Mandats"
        echo "5) Import Amendements"
        echo "6) Import Dossiers"
        echo "7) Import Documents"
        echo "8) Import Réunions"
        echo "9) Import Questions"
        echo "10) Import Débats"
        echo "0) Back"
        echo ""
        echo "=============================================="
        read -p "Select an option: " option

        case $option in
            1) run_import_all --auto-cleanup ;;
            2) run_import_acteurs ;;
            3) run_import_scrutins ;;
            4) run_import_mandats ;;
            5) run_import_amendements ;;
            6) run_import_dossiers;;
            7) run_import_documents;;
            8) run_import_reunions;;
            9) run_import_questions;;
            10) run_import_debats;;
            0) return ;;
            *) echo "⚠️  Invalid option, please try again." ;;
        esac
    done
}

aggregate_menu() {
    while true; do
        echo "=============================================="
        echo "  AGGREGATION JOBS"
        echo "=============================================="
        echo ""
        echo "1) Aggregate All (Refresh)"
        echo "2) Aggregate All (Create - One shot)"
        echo "3) Aggregate Acteurs (Refresh)"
        echo "4) Aggregate Acteurs (Create - One shot)"
        echo "5) Aggregate Groupes (Refresh)"
        echo "6) Aggregate Groupes (Create - One shot)"
        echo "7) Aggregate Calendar (Refresh)"
        echo "8) Aggregate Calendar (Create - One shot)"
        echo "9) Aggregate Deputes (Refresh)"
        echo "10) Aggregate Deputes (Create - One shot)"
        echo "11) Recreate View(s) (DROP + CREATE, on demand)"
        echo "12) Aggregate Présence (Refresh : reunions, debats, scrutins, presence)"
        echo "13) Aggregate Présence (Create - One shot)"
        echo "14) Aggregate Rémunération (Refresh)"
        echo "15) Aggregate Rémunération (Create - One shot)"
        echo "16) Check Views (vues en retard sur leur .sql)"
        echo "17) Sync Views (supprime / crée / recrée les vues pour suivre le repo)"
        echo "18) Recreate Stale Views (recrée seulement les vues en retard)"
        echo "19) Aggregate Score (Refresh)"
        echo "20) Aggregate Score (Create - One shot)"
        echo "21) Aggregate Questions (Refresh)"
        echo "22) Aggregate Questions (Create - One shot)"
        echo "0) Back"
        echo ""
        echo "=============================================="
        read -p "Select an option: " option

        case $option in
            1) run_aggregate_all_refresh ;;
            2) run_aggregate_all_one_shot ;;
            3) run_aggregate_acteurs_refresh ;;
            4) run_aggregate_acteurs_one_shot ;;
            5) run_aggregate_groupes_refresh ;;
            6) run_aggregate_groupes_one_shot ;;
            7) run_aggregate_calendar_refresh ;;
            8) run_aggregate_calendar_one_shot ;;
            9) run_aggregate_deputes_refresh ;;
            10) run_aggregate_deputes_one_shot ;;
            11) run_aggregate_recreate_view ;;
            12) run_aggregate_presence_refresh ;;
            13) run_aggregate_presence_one_shot ;;
            14) run_aggregate_remuneration_refresh ;;
            15) run_aggregate_remuneration_one_shot ;;
            16) run_aggregate_check_views ;;
            17) run_aggregate_sync_views ;;
            18) run_aggregate_recreate_stale ;;
            19) run_aggregate_score_refresh ;;
            20) run_aggregate_score_one_shot ;;
            21) run_aggregate_questions_refresh ;;
            22) run_aggregate_questions_one_shot ;;
            0) return ;;
            *) echo "⚠️  Invalid option, please try again." ;;
        esac
    done
}

unit_job_menu() {
    while true; do
        echo "=============================================="
        echo "  UNIT JOB MENU"
        echo "=============================================="
        echo ""
        echo "1) Download Jobs"
        echo "2) Parser Jobs"
        echo "3) Import Jobs"
        echo "4) Aggregation Jobs"
        echo "0) Back"
        echo ""
        echo "=============================================="
        read -p "Select an option: " option

        case $option in
            1) download_menu ;;
            2) parser_menu ;;
            3) import_menu ;;
            4) aggregate_menu ;;
            0) return ;;
            *) echo "⚠️  Invalid option, please try again." ;;
        esac
    done
}

# ==============================================================================
# MAIN MENU
# ==============================================================================

while true; do
    echo "=============================================="
    echo " "
    echo "  DEPUTYDEX MAIN MENU"
    echo " "
    echo "=============================================="
    echo " ----------- "
    echo "  WORKFLOWS"
    echo " ----------- "
    echo "  1) Init          (Download + Parse + Import + Referentials CREATE + Enrichment + Aggregate CREATE)"
    echo "  2) Update        (Download + Parse + Import + Referentials UPDATE + Enrichment + Aggregate UPDATE)"
    echo " "
    echo " ----------- "
    echo "  FULL JOBS"
    echo " ----------- "
    echo "  3) Download All"
    echo "  4) Parse All"
    echo "  5) Import All"
    echo "  6) Aggregate All (Refresh)"
    echo "  7) Aggregate All (One shot)"
    echo "  8) Referentials Create / Update"
    echo "  9) Enrichment All"
    echo "  10) Recreate View(s) (DROP + CREATE, on demand)"
    echo " "
    echo " ----------- "
    echo "  VUES & CACHE"
    echo " ----------- "
    echo "  c)  Check Views          (lecture seule : vues en retard, absentes, retirées)"
    echo "  s)  Sync Views           (aligne la base sur le repo : supprime / crée / recrée)"
    echo "  r)  Recreate Stale Views (recrée seulement les vues en retard)"
    echo "  f)  Revalidate Front Cache"
    echo "  w)  Warm Front Cache"
    echo " "
    echo " ----------- "
    echo "  RECHERCHE"
    echo " ----------- "
    echo "  i)  Check Search Index   (l'indexation peut-elle tourner ? n'indexe rien)"
    echo "  I)  Sync Search Index    (attend la fin de l'update, puis indexe)"
    echo " "
    echo " ----------- "
    echo "  UNIT JOBS"
    echo " ----------- "
    echo "  11) See unit Jobs"
    echo "  u)  Update Dataset Monitoring"
    echo " "
    echo "  0) Quit"
    echo " "
    echo "=============================================="
    read -p "Select an option: " option

    case $option in
        1) workflow_init ;;
        2) workflow_update ;;
        3) echo "📥 Downloading All..."  && run_download_all ;;
        4) echo "🛠  Parsing All..."     && run_parser_all ;;
        5) echo "📤 Importing All..."    && run_import_all --auto-cleanup ;;
        6) echo "📊 Aggregating All..."  && run_aggregate_all_refresh ;;
        7) echo "📊 Aggregating All (Create)..." && run_aggregate_all_one_shot ;;
        8) echo "📊 Referentials Update ..."  &&  run_update_all_referentials_tables ;;
        9) echo "📊 Enrichment All ..."  &&  run_all_enrichment_tables ;;
        10) run_aggregate_recreate_view ;;
        c|C) run_aggregate_check_views ;;
        s|S) run_aggregate_sync_views ;;
        r|R) run_aggregate_recreate_stale ;;
        f|F) echo "🧹 Revalidate Front Cache..." && run_front_cache_revalidate ;;
        w|W) echo "🔥 Warm Front Cache..." && run_front_cache_warm ;;
        11) unit_job_menu ;;
        i) run_search --check ;;
        I) echo "🔎 Sync Search Index..." && run_search ;;
        u|U) echo "🗓  Update Dataset Monitoring..." && run_monitor_dataset_update ;;
        0) echo "Bye! 👋" && exit 0 ;;
        *) echo "⚠️  Invalid option, please try again." ;;
    esac

    echo ""
    echo "=============================================="
    echo "✅ Done"
    echo "=============================================="
    echo ""
done