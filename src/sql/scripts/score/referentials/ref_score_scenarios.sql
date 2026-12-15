-- ref_score_scenarios / ref_score_scenario_poids : référentiel manuel — scénarios
-- de barème du score proposés sur le front, dans l'ordre de "ordre".
--
-- Le scénario par_defaut n'a pas de poids ici : ce sont ceux de
-- ref_score_themes, que les vues utilisent. Les autres donnent un poids relatif
-- par thème (ramené en % du total par le front) ; un thème absent compte pour 0.
-- N'est pas proposé un scénario qui cite un thème désactivé (poids 0 dans
-- ref_score_themes), ou dont les parts, ramenées en % au dixième, ne font pas
-- 100 % pile (ex. 3 thèmes à égalité : 33,3 × 3 = 99,9). Ajouter un thème
-- demande de l'ajouter à « Tout à égalité ».
--
-- Les poids sont réécrits à chaque passage : retirer une ligne retire le thème
-- du scénario. Un scénario retiré de ce fichier reste en base : le supprimer
-- à la main (ses poids suivent, ON DELETE CASCADE).

INSERT INTO ref_score_scenarios (scenario, libelle, description, ordre, par_defaut)
VALUES
    ('defaut', 'Équilibré',
     'Le barème de DeputyDex : le vote d''abord, puis la commission, puis chaque forme d''initiative.',
     1, true),
    ('presence', 'Présence et votes',
     'Ce qui compte : être là quand l''Assemblée décide, en séance comme en commission.',
     2, false),
    ('legislateur', 'Faire la loi',
     'Écrire et améliorer les textes : amendements adoptés, rapports, amendements déposés.',
     3, false),
    ('controle', 'Contrôler le Gouvernement',
     'Questionner et débattre : questions au Gouvernement et prises de parole en séance.',
     4, false),
    ('egalite', 'Tout à égalité',
     'Aucun thème ne compte plus qu''un autre.',
     5, false)
ON CONFLICT (scenario) DO UPDATE
    SET libelle     = EXCLUDED.libelle,
        description = EXCLUDED.description,
        ordre       = EXCLUDED.ordre,
        par_defaut  = EXCLUDED.par_defaut,
        updated_at  = now();

DELETE FROM ref_score_scenario_poids
WHERE scenario IN ('defaut', 'presence', 'legislateur', 'controle', 'egalite');

INSERT INTO ref_score_scenario_poids (scenario, theme, poids)
VALUES
    ('presence', 'votes_solennels', 40),
    ('presence', 'scrutins_ordinaires', 30),
    ('presence', 'commission', 30),

    ('legislateur', 'amendements_adoptes', 35),
    ('legislateur', 'rapports', 30),
    ('legislateur', 'amendements_deposes', 25),
    ('legislateur', 'commission', 10),

    ('controle', 'questions', 50),
    ('controle', 'interventions', 35),
    ('controle', 'votes_solennels', 15),

    ('egalite', 'votes_solennels', 1),
    ('egalite', 'scrutins_ordinaires', 1),
    ('egalite', 'commission', 1),
    ('egalite', 'interventions', 1),
    ('egalite', 'questions', 1),
    ('egalite', 'amendements_deposes', 1),
    ('egalite', 'amendements_adoptes', 1),
    ('egalite', 'rapports', 1);