-- ref_pres_elections : référentiel manuel — élections présidentielles suivies.
--
-- Une élection = une ligne ; le front est paramétré par "slug". Pour ajouter la
-- suivante (2032) : une ligne ici, ses candidats, ses programmes et ses
-- propositions dans les fichiers voisins. Aucun changement de code.
--
-- Les dates des tours sont PROVISOIRES tant que le décret de convocation n'est
-- pas publié (consultation sur le calendrier rouverte le 9 décembre 2026).
-- "mandat_debut" / "mandat_fin" restent NULL jusqu'au second tour. "phase" :
-- candidatures | campagne | mandat | terminee.

INSERT INTO ref_pres_elections (slug, annee, tour1_date, tour2_date, mandat_debut, mandat_fin, phase)
VALUES
    ('2027', 2027, '2027-04-18', '2027-05-02', NULL, NULL, 'candidatures')
ON CONFLICT (slug) DO UPDATE
    SET annee        = EXCLUDED.annee,
        tour1_date   = EXCLUDED.tour1_date,
        tour2_date   = EXCLUDED.tour2_date,
        mandat_debut = EXCLUDED.mandat_debut,
        mandat_fin   = EXCLUDED.mandat_fin,
        phase        = EXCLUDED.phase,
        updated_at   = now();
