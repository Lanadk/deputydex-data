-- ref_score_themes : référentiel manuel — thèmes du score d'activité des
-- députés et des groupes (vues du domaine score des agrégations).
--
-- "theme" est la clé lue par le front et par les vues (une valeur par thème
-- dans mv_deputes_score_valeurs) : ajouter un thème demande aussi de calculer
-- sa valeur dans cette vue.
--
-- poids : relatif, ramené en % du total des thèmes par les vues ; 0 désactive
-- le thème. Provisoire : à caler sur la répartition réelle des scores.
--
-- seuil : base minimale pour être classé sur le thème, dans l'unité de la base
-- du thème (voir mv_deputes_score_valeurs) :
--   - votes_solennels      : scrutins publics solennels attendus
--   - scrutins_ordinaires  : scrutins publics ordinaires attendus
--   - commission           : convocations en commission
--   - autres thèmes        : mois de mandat actifs
-- Sous le seuil, le thème n'est pas compté pour le député et son poids est
-- redistribué sur les autres.

INSERT INTO ref_score_themes (theme, libelle, description, poids, unite, seuil)
VALUES
    ('votes_solennels', 'Votes solennels',
     'Votes exprimés parmi les votes solennels où il pouvait voter.',
     20, 'pourcentage', 5),
    ('scrutins_ordinaires', 'Scrutins ordinaires',
     'Votes exprimés parmi les scrutins publics ordinaires où il pouvait voter.',
     15, 'pourcentage', 100),
    ('commission', 'Travail en commission',
     'Réunions de commission où il est noté présent, parmi celles où il est convoqué.',
     15, 'pourcentage', 10),
    ('interventions', 'Interventions en séance',
     'Prises de parole dans l''hémicycle, par mois de mandat.',
     10, 'par_mois', 3),
    ('questions', 'Questions au Gouvernement',
     'Questions écrites et orales posées, par mois de mandat.',
     10, 'par_mois', 3),
    ('amendements_deposes', 'Amendements déposés',
     'Amendements dont il est l''auteur, par mois de mandat.',
     10, 'par_mois', 3),
    ('amendements_adoptes', 'Amendements adoptés',
     'Amendements dont il est l''auteur et qui ont été adoptés, par mois de mandat.',
     10, 'par_mois', 3),
    ('rapports', 'Rapports',
     'Textes dont il a été nommé rapporteur, par an de mandat.',
     10, 'par_an', 3)
ON CONFLICT (theme) DO UPDATE
    SET libelle     = EXCLUDED.libelle,
        description = EXCLUDED.description,
        poids       = EXCLUDED.poids,
        unite       = EXCLUDED.unite,
        seuil       = EXCLUDED.seuil,
        updated_at  = now();
