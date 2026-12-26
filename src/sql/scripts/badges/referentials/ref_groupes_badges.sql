-- ref_groupes_badges : référentiel manuel — badges de la fiche groupe (vue
-- agg_groupes_badges du domaine badges des agrégations).
--
-- "badge" est la clé lue par le front et par la vue : ajouter un badge demande
-- aussi de calculer son obtention dans la vue. "shape" désigne le dessin du
-- badge dans le front.
--
-- unit : unité du seuil et de l'avancement affiché (count, percent ou rank,
-- la place parmi les groupes).
--
-- threshold : valeur à atteindre. min_base : base minimale avant d'évaluer un
-- taux (nombre de scrutins) ou un classement (nombre de mois d'activité) ; pour
-- majority-maker, écart de voix en dessous duquel un scrutin est serré. La
-- description affichée reprend ces valeurs : les modifier ensemble.

INSERT INTO ref_groupes_badges (badge, label, description, shape, threshold, unit, min_base, display_order)
VALUES
    ('united', 'Bloc soudé',
     'A terminé une législature avec, en moyenne, au moins 98 % de ses votants suivant sa position majoritaire (500 scrutins au moins).',
     'bouclier', 98, 'percent', 500, 1),
    ('full-house', 'Hémicycle rempli',
     'A terminé une législature en tête des groupes pour la participation aux scrutins publics.',
     'hemicycle', 1, 'rank', 6, 2),
    ('workshop', 'Atelier d''amendements',
     'Ses membres ont déposé au moins 20 000 amendements.',
     'feuille', 20000, 'count', 0, 3),
    ('majority-maker', 'Faiseur de majorité',
     'Du côté du résultat sur au moins 300 scrutins tranchés à moins de 5 voix d''écart.',
     'etoile', 300, 'count', 5, 4),
    ('coalition-builder', 'Bâtisseur de coalitions',
     'A terminé une législature en ayant voté comme au moins cinq autres groupes sur 70 % des scrutins (500 scrutins au moins).',
     'engrenage', 70, 'percent', 500, 5),
    ('spokesperson', 'Porte-voix',
     'A terminé une législature en tête des groupes pour la prise de parole en séance, rapportée à son effectif.',
     'micro', 1, 'rank', 6, 6),
    ('lawmaker', 'Fabrique de lois',
     'Au moins 10 textes déposés par ses membres ont été promulgués.',
     'cristal', 10, 'count', 0, 7),
    ('opposition', 'Opposition frontale',
     'A terminé une législature en ayant voté contre au moins la moitié des textes à leur vote d''ensemble sur les projets de loi (20 votes au moins).',
     'eclair', 50, 'percent', 20, 8),
    ('institution', 'Institution',
     'Présent sous le même nom dans au moins 2 des législatures couvertes par Deputedex.',
     'octogone', 2, 'count', 0, 9),
    ('night-watch', 'Veilleurs de nuit',
     'Ses membres ont pris la parole dans au moins 300 séances de nuit (ouvertes à 21 h ou après).',
     'lune', 300, 'count', 0, 10),
    ('hecklers', 'Chahuteurs',
     'A terminé une législature en tête des groupes pour les interruptions en séance, rapportées à son effectif.',
     'bulle', 1, 'rank', 6, 11)
ON CONFLICT (badge) DO UPDATE
    SET label         = EXCLUDED.label,
        description   = EXCLUDED.description,
        shape         = EXCLUDED.shape,
        threshold     = EXCLUDED.threshold,
        unit          = EXCLUDED.unit,
        min_base      = EXCLUDED.min_base,
        display_order = EXCLUDED.display_order,
        updated_at    = now();
