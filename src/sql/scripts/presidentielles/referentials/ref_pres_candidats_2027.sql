-- ref_pres_candidats (élection 2027) : référentiel manuel — candidats.
--
-- "site_url" : site officiel du candidat ou de sa campagne (jamais un comparateur
-- ni un média) ; NULL quand il n'a pas été trouvé.
-- "source_url" : page qui atteste la candidature. Préférer une page officielle ;
-- à défaut, un article de presse, ou à défaut le comparateur programmes-2027.fr.
-- Relevés au 18 décembre 2026.
--
-- "statut" : pressenti | declare | parrainages_valides | liste_officielle | retire.
-- Aucune liste n'est officielle avant la décision du Conseil constitutionnel
-- (parrainages à remettre avant le 12 mars 2027 selon le calendrier provisoire).
-- Un candidat qui renonce passe à "retire" : on ne le supprime pas.
-- ("pressenti" : intention exprimée, sans déclaration de candidature formelle.)
--
-- Marine Le Pen : candidature déclarée, mais son inéligibilité fait l'objet d'un
-- pourvoi en cassation ; Jordan Bardella est le candidat de recours annoncé du
-- RN. À mettre à jour dès la décision. Le site du RN renvoie une redirection que
-- nos outils n'ont pas pu suivre : "site_url" reste à renseigner.
--
-- Marine Tondelier a renoncé le 13 décembre 2026 : elle n'est pas dans la liste.
--
-- Olivier Becht : les sources divergent sur son parti (Agir, Renaissance) ;
-- « Sans étiquette » est celle de votons-2027.fr, à confirmer.
-- Pas encore ajoutés, faute de source fiable : Emmanuel Dubuisson (Les Gaulois)
-- et Mira Markovic (Parti animaliste), listés par votons-2027.fr.
--
-- "groupe_code" (ref_groupes.code) est renseigné quand le parti a un groupe à
-- l'Assemblée ; NULL tant que le rapprochement n'a pas été fait.

INSERT INTO ref_pres_candidats (election, slug, nom, parti, parti_sigle, groupe_code, statut, source_url, site_url)
VALUES
    ('2027', 'nathalie-arthaud',      'Nathalie Arthaud',      'Lutte ouvrière',            'LO',  NULL, 'declare',  'https://www.nathalie-arthaud.info/',                                                                                                         'https://www.nathalie-arthaud.info/'),
    ('2027', 'gabriel-attal',         'Gabriel Attal',         'Renaissance',               'RE',  NULL, 'declare',  'https://attalpresident.fr/',                                                                                                                 'https://attalpresident.fr/'),
    ('2027', 'xavier-bertrand',       'Xavier Bertrand',       'Nous France',               NULL,  NULL, 'declare',  'https://lcp.fr/actualites/2027-figure-de-la-droite-xavier-bertrand-confirme-qu-il-sera-candidat-a-l-election',                              NULL),
    ('2027', 'dominique-de-villepin', 'Dominique de Villepin', 'La France humaniste',       'LFH', NULL, 'declare',  'https://lafrancehumaniste.fr/programme/reussir-a-nouveau/conclusion.html',                                                                   'https://lafrancehumaniste.fr/'),
    ('2027', 'nicolas-dupont-aignan', 'Nicolas Dupont-Aignan', 'Debout la France',          'DLF', NULL, 'declare',  'https://www.debout-la-france.fr/nicolas-dupont-aignan/',                                                                                     'https://www.debout-la-france.fr/'),
    ('2027', 'raphael-glucksmann',    'Raphaël Glucksmann',    'Place publique',            'PP',  NULL, 'declare',  'https://glucks2027.fr/',                                                                                                                     'https://glucks2027.fr/'),
    ('2027', 'marine-le-pen',         'Marine Le Pen',         'Rassemblement national',    'RN',  NULL, 'declare',  'https://programmes-2027.fr/programmes/',                                                                                                     NULL),
    ('2027', 'david-lisnard',         'David Lisnard',         'Nouvelle Énergie',          'NE',  NULL, 'declare',  'https://www.lisnard2027.fr/',                                                                                                                'https://www.lisnard2027.fr/'),
    ('2027', 'jean-luc-melenchon',    'Jean-Luc Mélenchon',    'La France insoumise',       'LFI', NULL, 'declare',  'https://melenchon2027.fr/',                                                                                                                  'https://melenchon2027.fr/'),
    ('2027', 'edouard-philippe',      'Édouard Philippe',      'Horizons',                  'HOR', NULL, 'declare',  'https://www.edouardphilippe.fr/edouard-philippe',                                                                                            'https://www.edouardphilippe.fr/'),
    ('2027', 'bruno-retailleau',      'Bruno Retailleau',      'Les Républicains',          'LR',  NULL, 'declare',  'https://www.letemps.ch/articles/en-france-bruno-retailleau-annonce-sa-candidature-a-la-presidentielle',                                      NULL),
    ('2027', 'fabien-roussel',        'Fabien Roussel',        'Parti communiste français', 'PCF', NULL, 'declare',  'https://fabienroussel2027.fr/',                                                                                                              'https://fabienroussel2027.fr/'),
    ('2027', 'francois-ruffin',       'François Ruffin',       'Debout !',                  'D!',  NULL, 'declare',  'https://programmes-2027.fr/programmes/',                                                                                                     'https://nouspresident.fr/'),
    ('2027', 'eric-zemmour',          'Éric Zemmour',          'Reconquête',                'REC', NULL, 'declare',  'https://programmes-2027.fr/programmes/',                                                                                                     'https://www.ericzemmour.fr/'),
    ('2027', 'teddy-riner',           'Teddy Riner',           'Sans étiquette',            NULL,  NULL, 'declare',  'https://www.riner2027.fr/',                                                                                                                  'https://www.riner2027.fr/'),
    ('2027', 'francois-asselineau',   'François Asselineau',   'Union populaire républicaine', 'UPR', NULL, 'declare', 'https://upr.fr/actualites/presidentielle-2027-parrainez-francois-asselineau-en-ligne-directe',                                              'https://upr.fr/'),
    ('2027', 'juan-branco',           'Juan Branco',           'Les Ruches',                NULL,  NULL, 'declare',  'https://www.sudradio.fr/sud-radio/lavocat-juan-branco-candidat-a-la-presidentielle',                                                         NULL),
    ('2027', 'clara-egger',           'Clara Egger',           'Solution démocratique',     NULL,  NULL, 'declare',  'https://solutiondemocratique.substack.com/p/premieres-retombees-medias-pour-notre',                                                          'https://solutiondemocratique.substack.com/'),
    ('2027', 'natacha-polony',        'Natacha Polony',        'Nous sommes la France',     NULL,  NULL, 'declare',  'https://lcp.fr/actualites/natacha-polony-annonce-sa-candidature-a-l-election-presidentielle-443808',                                         NULL),
    ('2027', 'delphine-batho',        'Delphine Batho',        'Génération écologie',       'GE',  NULL, 'declare',  'https://www.linfodurable.fr/lex-ministre-delphine-batho-candidate-la-presidentielle-pour-conjurer-la-rikikisation-de-lecologie',            NULL),
    ('2027', 'bernard-cazeneuve',     'Bernard Cazeneuve',     'La Convention',             NULL,  NULL, 'pressenti', 'https://lcp.fr/actualites/presidentielle-2027-bernard-cazeneuve-fait-part-de-sa-volonte-pleine-et-entiere-d-etre',                         NULL),
    ('2027', 'anasse-kazib',          'Anasse Kazib',          'Révolution permanente',     'RP',  NULL, 'declare',  'https://stephanelarue.com/anasse-kazib-se-lance-dans-la-presidentielle-2027-avec-revolution-permanente/',                                    NULL),
    ('2027', 'selma-labib',           'Selma Labib',           'NPA-Révolutionnaires',      NULL,  NULL, 'declare',  'https://speakoutsocialists.org/?p=31844',                                                                                                    NULL),
    ('2027', 'antoine-mikolajczak',   'Antoine Mikolajczak',   'Équinoxe',                  NULL,  NULL, 'pressenti', 'https://www.parlons-politique.fr/elections/equinoxe-veut-peser-en-2027-son-projet-ecologique-devra-convaincre-les-elus-et-repondre-aux-inquietudes-des-menages_32325/', NULL),
    ('2027', 'florian-philippot',     'Florian Philippot',     'Les Patriotes',             NULL,  NULL, 'declare',  'https://www.sudradio.fr/politique/je-suis-candidat-florian-philippot-se-lance-pour-la-presidentielle-de-2027',                               NULL),
    ('2027', 'olivier-becht',         'Olivier Becht',         'Sans étiquette',            NULL,  NULL, 'declare',  'https://touteleurope.eu/vie-politique-des-etats-membres/presidentielle-2027-qui-sont-les-candidats-deja-declares',                          NULL),
    ('2027', 'gilles-platret',        'Gilles Platret',        'Divers droite',             NULL,  NULL, 'declare',  'https://www.lyoncapitale.fr/?p=521848',                                                                                                      NULL),
    ('2027', 'francis-lalanne',       'Francis Lalanne',       'France Libre',              NULL,  NULL, 'declare',  'https://www.parismatch.be/actualites/monde/2026/08/20/presidentielle-2027-en-france-francis-lalanne-se-porte-officiellement-candidat-MPG3IRWASFFBDB6PSNEI32JVZA/', NULL)
ON CONFLICT (election, slug) DO UPDATE
    SET nom         = EXCLUDED.nom,
        parti       = EXCLUDED.parti,
        parti_sigle = EXCLUDED.parti_sigle,
        groupe_code = EXCLUDED.groupe_code,
        statut      = EXCLUDED.statut,
        source_url  = EXCLUDED.source_url,
        site_url    = EXCLUDED.site_url,
        updated_at  = now();
