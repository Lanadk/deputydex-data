-- ==============================================================================
-- VERIFY FINAL COUNT REF TABLES
-- Vérifie que les tables de référence sont bien peuplées
-- ==============================================================================

SELECT 'acteurs_groupes' AS table_name, COUNT(*) AS total FROM acteurs_groupes
UNION ALL
SELECT 'scrutins_amendements', COUNT(*) FROM scrutins_amendements
UNION ALL
SELECT 'debats_points_amendements', COUNT(*) FROM debats_points_amendements;