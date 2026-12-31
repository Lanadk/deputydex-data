-- ref_pres_propositions (élection 2027) : référentiel manuel — propositions.
--
-- Le texte est CITÉ MOT POUR MOT depuis la source, sans reformulation. Chaque
-- proposition porte l'endroit exact où la retrouver ("reference", "url_source").
-- "relu_le" : date de relecture humaine contre la source, saisie dans ce
-- fichier pour rester versionnée ; NULL = pas encore relue, et le front ne
-- l'affiche pas. Modifier un texte : remettre "relu_le" à NULL jusqu'à la
-- nouvelle relecture. "cle" est stable : elle permet de rejouer ce fichier sans
-- doublon.
--
-- Amorce : deux propositions du plan santé de La France insoumise, à relire.

INSERT INTO ref_pres_propositions (programme_id, cle, theme, ordre, texte, reference, url_source, mesure_phare, relu_le)
SELECT p.id, v.cle, v.theme, v.ordre, v.texte, v.reference, v.url_source, false, v.relu_le::date
FROM (VALUES
    ('jean-luc-melenchon', 'plan-sante-3-1-1', 'sante', 1,
     'Supprimer les franchises médicales et les participations forfaitaires sur les soins',
     'Plan santé, 3.1.1 « Lever les premiers obstacles financiers aux soins »',
     'https://melenchon2027.fr/programme/plans-thematiques/sante/', NULL),
    ('jean-luc-melenchon', 'plan-sante-3-1-3', 'sante', 2,
     'Recruter des psychiatres et des soignant·es et créer 2 500 postes de psychologues dans les centres médico-psychologiques',
     'Plan santé, 3.1.3 « Répondre à la crise de la psychiatrie »',
     'https://melenchon2027.fr/programme/plans-thematiques/sante/', NULL)
) AS v(slug, cle, theme, ordre, texte, reference, url_source, relu_le)
JOIN ref_pres_candidats c ON c.election = '2027' AND c.slug = v.slug
JOIN ref_pres_programmes p ON p.candidat_id = c.id AND p.version = 1
ON CONFLICT (programme_id, cle) DO UPDATE
    SET theme      = EXCLUDED.theme,
        ordre      = EXCLUDED.ordre,
        texte      = EXCLUDED.texte,
        reference  = EXCLUDED.reference,
        url_source = EXCLUDED.url_source,
        relu_le    = EXCLUDED.relu_le,
        updated_at = now();
