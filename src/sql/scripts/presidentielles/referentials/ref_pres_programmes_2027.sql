-- ref_pres_programmes (élection 2027) : référentiel manuel — programmes publiés.
--
-- Une ligne = une version d'un programme, avec l'adresse de sa source OFFICIELLE
-- (site du candidat ou de son parti). Relevé le 18 décembre 2026.
-- "date_consultation" : date à laquelle la page a été ouverte et lue ; NULL =
-- jamais ouverte. Ne publier les propositions d'un programme qu'une fois sa
-- source consultée. Une page lue ne vaut pas relecture du PDF qu'elle propose.
-- "etat" : complet | partiel | plans (programme publié par plans successifs).
-- "date_publication" : NULL quand la source n'en affiche pas.
--
-- Pas de ligne, faute de programme publié ou de source officielle atteinte :
--   Marine Le Pen / RN (site officiel inaccessible à nos outils ; le seul
--     document relevé est le programme des législatives 2024),
--   Xavier Bertrand, François Asselineau (« programme 2027 publié prochainement »),
--   Teddy Riner (9 thèmes d'une phrase, sans mesures), et les candidats sans
--   site officiel trouvé.
-- Pour Retailleau, la page est celle du parti (Les Républicains), pas un
-- programme propre au candidat. Pour Mélenchon, la page /programme/livre/ n'expose
-- que le sommaire du livre.

INSERT INTO ref_pres_programmes (candidat_id, version, titre, etat, date_publication, url_source, date_consultation)
SELECT c.id, 1, v.titre, v.etat, v.date_publication::date, v.url_source, v.date_consultation::date
FROM (VALUES
    ('jean-luc-melenchon',    'L''Avenir en commun – Le programme de la Nouvelle France',               'complet', NULL,         'https://melenchon2027.fr/programme/livre/',                                         '2026-12-18'),
    ('dominique-de-villepin', 'Réussir à nouveau : le programme de Dominique de Villepin pour 2027',     'complet', NULL,         'https://lafrancehumaniste.fr/programme/reussir-a-nouveau/',                         '2026-12-18'),
    ('nathalie-arthaud',      'Brochure de campagne',                                                    'partiel', '2026-06-26', 'https://www.nathalie-arthaud.info/presidentielle/documents/brochure-juin-2026-195370.html', '2026-12-18'),
    ('gabriel-attal',         'Mon programme pour la présidentielle',                                    'partiel', NULL,         'https://attalpresident.fr/programme',                                               '2026-12-18'),
    ('nicolas-dupont-aignan', 'Projet - Debout La France',                                               'partiel', NULL,         'https://www.debout-la-france.fr/notre-projet/',                                     '2026-12-18'),
    ('raphael-glucksmann',    'L''Acte I',                                                               'partiel', NULL,         'https://place-publique.eu/pages/6mRSwq5tuSrSi68Cw1IADX/l-acte-i',                  '2026-12-18'),
    ('david-lisnard',         'Le programme pour 2027 – Nouvelle Énergie',                               'partiel', NULL,         'https://www.unenouvelleenergie.fr/notre-programme/',                                '2026-12-18'),
    ('edouard-philippe',      'Le programme – Avec Édouard 2027',                                        'partiel', NULL,         'https://www.edouardphilippe.fr/programme',                                          '2026-12-18'),
    ('bruno-retailleau',      'Nos propositions – Les Républicains',                                     'partiel', NULL,         'https://republicains.fr/nos-propositions/',                                         '2026-12-18'),
    ('fabien-roussel',        'Nos propositions – Site de campagne de Fabien Roussel',                   'partiel', NULL,         'https://fabienroussel2027.fr/pages/1rwsiNi7SAI0XvTGq0MO4N/nos-propositions',       '2026-12-18'),
    ('francois-ruffin',       'Notre programme – Ruffin 2027',                                           'partiel', NULL,         'https://nouspresident.fr/notre-programme/',                                         '2026-12-18'),
    ('eric-zemmour',          'Nos priorités pour les Français',                                         'partiel', NULL,         'https://www.ericzemmour.fr/priorites',                                              '2026-12-18')
) AS v(slug, titre, etat, date_publication, url_source, date_consultation)
JOIN ref_pres_candidats c ON c.election = '2027' AND c.slug = v.slug
ON CONFLICT (candidat_id, version) DO UPDATE
    SET titre             = EXCLUDED.titre,
        etat              = EXCLUDED.etat,
        date_publication  = EXCLUDED.date_publication,
        url_source        = EXCLUDED.url_source,
        date_consultation = EXCLUDED.date_consultation,
        updated_at        = now();
