-- ref_indemnites_parlementaires : référentiel manuel (absent de l'open data) —
-- barème mensuel brut de l'indemnité parlementaire des députés.
--
-- Indemnité parlementaire = base + résidence (3 % de la base) + fonction
-- (25 % de base + résidence). Elle suit le point d'indice de la fonction
-- publique : gel de février 2017 à juin 2022, +3,5 % au 1er juillet 2022,
-- +1,5 % au 1er juillet 2023, +5 points d'indice au 1er janvier 2024.
-- Montants recoupés : AN, fiche de synthèse n° 7 « La situation matérielle du
-- député » (montants depuis le 1er janvier 2024, fiche de janvier 2026) ; LCP
-- (juillet 2023) ; montants de juillet 2022 et d'avant = montants suivants
-- divisés par les revalorisations, cohérents au centime avec les totaux publiés
-- (7 239,91 € puis 7 493,30 €).
--
-- Indemnités spéciales (Bureau, présidences de commission…) : seuls les montants
-- de la fiche n° 7 actuelle sont publiés ; appliqués à toute la période faute
-- de barème historique (approximation, quelques dizaines d'euros avant 2024).
--
-- date_fin = veille de la revalorisation suivante ; NULL = en vigueur.

INSERT INTO ref_indemnites_parlementaires (composante, libelle, montant_mensuel, date_debut, date_fin, source)
VALUES
    -- Indemnité de base
    ('base', 'Indemnité de base', 5623.23, '2017-02-01', '2022-06-30', 'Point d''indice de février 2017'),
    ('base', 'Indemnité de base', 5820.04, '2022-07-01', '2023-06-30', 'Point d''indice +3,5 % au 1er juillet 2022'),
    ('base', 'Indemnité de base', 5907.34, '2023-07-01', '2023-12-31', 'Point d''indice +1,5 % au 1er juillet 2023 (LCP)'),
    ('base', 'Indemnité de base', 5931.95, '2024-01-01', NULL, 'AN, fiche de synthèse n° 7 (depuis le 1er janvier 2024)'),

    -- Indemnité de résidence : 3 % de la base
    ('residence', 'Indemnité de résidence', 168.70, '2017-02-01', '2022-06-30', '3 % de l''indemnité de base'),
    ('residence', 'Indemnité de résidence', 174.60, '2022-07-01', '2023-06-30', '3 % de l''indemnité de base'),
    ('residence', 'Indemnité de résidence', 177.22, '2023-07-01', '2023-12-31', '3 % de l''indemnité de base (LCP)'),
    ('residence', 'Indemnité de résidence', 177.96, '2024-01-01', NULL, 'AN, fiche de synthèse n° 7'),

    -- Indemnité de fonction : 25 % de base + résidence ; seule part touchée par les retenues pour absence
    ('fonction', 'Indemnité de fonction', 1447.98, '2017-02-01', '2022-06-30', '25 % de base + résidence'),
    ('fonction', 'Indemnité de fonction', 1498.66, '2022-07-01', '2023-06-30', '25 % de base + résidence'),
    ('fonction', 'Indemnité de fonction', 1521.14, '2023-07-01', '2023-12-31', '25 % de base + résidence (LCP)'),
    ('fonction', 'Indemnité de fonction', 1527.48, '2024-01-01', NULL, 'AN, fiche de synthèse n° 7'),

    -- Indemnités spéciales (montants de la fiche n° 7, appliqués à toute la période)
    ('president_assemblee', 'Président de l''Assemblée nationale', 7698.50, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7'),
    ('questeur', 'Questeur', 5300.36, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7'),
    ('vice_president', 'Vice-président de l''Assemblée', 1099.79, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7'),
    ('president_commission', 'Président de commission permanente', 931.76, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7'),
    ('rapporteur_general', 'Rapporteur général (finances, affaires sociales)', 931.76, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7'),
    ('president_opecst', 'Président de l''OPECST', 931.76, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7'),
    ('secretaire_bureau', 'Secrétaire du Bureau', 733.19, '2017-02-01', NULL, 'AN, fiche de synthèse n° 7')
ON CONFLICT (composante, date_debut) DO UPDATE
    SET libelle         = EXCLUDED.libelle,
        montant_mensuel = EXCLUDED.montant_mensuel,
        date_fin        = EXCLUDED.date_fin,
        source          = EXCLUDED.source,
        updated_at      = now();
