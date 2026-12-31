-- ==============================================================================
-- VERIFY FINAL COUNT REF TABLES
-- Vérifie que les tables de référence sont bien peuplées
-- ==============================================================================

SELECT 'ref_scrutin_type' AS table_name, COUNT(*) AS total FROM ref_scrutin_type
UNION ALL
SELECT 'ref_organe_type', COUNT(*) FROM ref_organe_type
UNION ALL
SELECT 'ref_groupes', COUNT(*) FROM ref_groupes
UNION ALL
SELECT 'ref_groupes_fondation', COUNT(*) FROM ref_groupes_fondation
UNION ALL
SELECT 'ref_acteurs_photos', COUNT(*) FROM ref_acteurs_photos
UNION ALL
SELECT 'ref_portraits', COUNT(*) FROM ref_portraits
UNION ALL
SELECT 'ref_mandats_presidentiels', COUNT(*) FROM ref_mandats_presidentiels
UNION ALL
SELECT 'ref_evenements_institutionnels', COUNT(*) FROM ref_evenements_institutionnels
UNION ALL
SELECT 'ref_fonctions_definitions', COUNT(*) FROM ref_fonctions_definitions
UNION ALL
SELECT 'ref_indemnites_parlementaires', COUNT(*) FROM ref_indemnites_parlementaires
UNION ALL
SELECT 'ref_score_themes', COUNT(*) FROM ref_score_themes
UNION ALL
SELECT 'ref_score_scenarios', COUNT(*) FROM ref_score_scenarios
UNION ALL
SELECT 'ref_score_scenario_poids', COUNT(*) FROM ref_score_scenario_poids
UNION ALL
SELECT 'ref_pres_elections', COUNT(*) FROM ref_pres_elections
UNION ALL
SELECT 'ref_pres_themes', COUNT(*) FROM ref_pres_themes
UNION ALL
SELECT 'ref_pres_candidats', COUNT(*) FROM ref_pres_candidats
UNION ALL
SELECT 'ref_pres_programmes', COUNT(*) FROM ref_pres_programmes
UNION ALL
SELECT 'ref_pres_propositions', COUNT(*) FROM ref_pres_propositions
UNION ALL
SELECT 'ref_deputes_badges', COUNT(*) FROM ref_deputes_badges
UNION ALL
SELECT 'ref_groupes_badges', COUNT(*) FROM ref_groupes_badges
ORDER BY table_name;