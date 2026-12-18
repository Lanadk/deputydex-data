-- ref_pres_themes : référentiel manuel — thèmes des propositions de campagne.
--
-- Liste stable, commune à toutes les élections : c'est ce qui permet de
-- comparer les candidats entre eux, et d'une élection à l'autre. N'ajouter un
-- thème qu'en dernier recours ; ne jamais en changer la clé ("theme").

INSERT INTO ref_pres_themes (theme, libelle, ordre)
VALUES
    ('economie-emploi',            'Économie et emploi',                    1),
    ('fiscalite-finances-publiques','Fiscalité et finances publiques',       2),
    ('pouvoir-achat-logement',     'Pouvoir d''achat et logement',          3),
    ('protection-sociale-retraites','Protection sociale et retraites',       4),
    ('sante',                      'Santé',                                 5),
    ('education-recherche',        'Éducation et recherche',                6),
    ('ecologie-energie',           'Écologie et énergie',                   7),
    ('agriculture-ruralite',       'Agriculture et ruralité',               8),
    ('securite-justice',           'Sécurité et justice',                   9),
    ('immigration-integration',    'Immigration et intégration',           10),
    ('europe-international-defense','Europe, international et défense',     11),
    ('institutions-democratie',    'Institutions et démocratie',           12),
    ('culture-numerique-medias',   'Culture, numérique et médias',         13),
    ('egalite-droits-laicite',     'Égalité, droits et laïcité',           14)
ON CONFLICT (theme) DO UPDATE
    SET libelle    = EXCLUDED.libelle,
        ordre      = EXCLUDED.ordre,
        updated_at = now();
