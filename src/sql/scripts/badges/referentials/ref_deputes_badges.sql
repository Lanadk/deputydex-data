-- ref_deputes_badges : référentiel manuel — badges de la fiche député (vue
-- agg_deputes_badges du domaine badges des agrégations).
--
-- "badge" est la clé lue par le front et par la vue : ajouter un badge demande
-- aussi de calculer son obtention dans la vue. "shape" désigne le dessin du
-- badge dans le front.
--
-- unit : unité du seuil et de l'avancement affiché (count, percent ou
-- top_percent).
--
-- threshold : valeur à atteindre (un nombre, ou un pourcentage pour pillar,
-- loyalist, orator et heckler). min_base : base minimale avant d'évaluer un
-- taux ou un classement ; pour decisive-vote, écart de voix en dessous duquel
-- un scrutin est serré. La description affichée reprend ces valeurs : les
-- modifier ensemble.

INSERT INTO ref_deputes_badges (badge, label, description, shape, threshold, unit, min_base, display_order)
VALUES
    ('pillar', 'Pilier de l''hémicycle',
     'A terminé une législature parmi les 10 % de députés qui participent le plus aux scrutins publics.',
     'hemicycle', 10, 'top_percent', 200, 1),
    ('rebel', 'Frondeur',
     'A voté au moins 100 fois contre la position majoritaire de son groupe.',
     'eclair', 100, 'count', 0, 2),
    ('loyalist', 'Fidèle au groupe',
     'A terminé une législature en ayant suivi la position majoritaire de son groupe dans au moins 99 % de ses votes (500 votes au moins).',
     'bouclier', 99, 'percent', 500, 3),
    ('decisive-vote', 'Voix décisive',
     'A voté du côté du résultat sur au moins 50 scrutins tranchés à moins de 5 voix d''écart.',
     'etoile', 50, 'count', 5, 4),
    ('writer', 'Plume législative',
     'A déposé au moins 500 amendements.',
     'feuille', 500, 'count', 0, 5),
    ('veteran', 'Vétéran',
     'A siégé dans au moins 3 des législatures couvertes par Deputedex.',
     'octogone', 3, 'count', 0, 6),
    ('contributor', 'Rouage',
     'A été auteur ou rapporteur sur au moins 10 dossiers législatifs.',
     'engrenage', 10, 'count', 0, 7),
    ('night-owl', 'Noctambule',
     'A pris la parole dans au moins 50 séances de nuit (ouvertes à 21 h ou après).',
     'lune', 50, 'count', 0, 8),
    ('rapporteur', 'Rapporteur',
     'A été rapporteur au fond d''un texte devenu loi.',
     'cristal', 1, 'count', 0, 9),
    ('orator', 'Tribun',
     'A terminé une législature parmi les 10 % de députés qui prennent le plus la parole en séance.',
     'micro', 10, 'top_percent', 6, 10),
    ('heckler', 'Interpellateur',
     'A terminé une législature parmi les 10 % de députés qui interrompent le plus les débats en séance.',
     'bulle', 10, 'top_percent', 6, 11)
ON CONFLICT (badge) DO UPDATE
    SET label         = EXCLUDED.label,
        description   = EXCLUDED.description,
        shape         = EXCLUDED.shape,
        threshold     = EXCLUDED.threshold,
        unit          = EXCLUDED.unit,
        min_base      = EXCLUDED.min_base,
        display_order = EXCLUDED.display_order,
        updated_at    = now();
