-- ============================================================
-- VIEW : mv_amendements_liste
-- ============================================================
-- Une ligne par amendement, avec tout ce que la liste affiche, filtre et
-- trie. Les textes restent dans la table amendements.
--
--   legislature_close : aucune issue ne viendra plus pour un « en cours ».
--   article           : « Article 2 », « Après l'article 2 », « État B ».
--   instance          : seance ou commission.
--   organe_uid        : organe d'examen, lu dans l'identifiant.
--   auteur            : nom de l'auteur, NULL pour le Gouvernement.
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_amendements_liste AS
SELECT
    i.uid,
    i.legislature,
    i.legislature < (SELECT MAX(number) FROM param_current_legislatures) AS legislature_close,
    a.numero_long                                        AS numero,
    CASE
        WHEN a.division_type IS DISTINCT FROM 'ARTICLE' THEN a.division_titre
        WHEN a.division_avant_apres IN ('Avant', 'Après', 'Apres')
            THEN CASE a.division_avant_apres WHEN 'Avant' THEN 'Avant ' ELSE 'Après ' END
                || CASE WHEN a.division_titre ~* '^articles' THEN 'les ' ELSE 'l''' END
                || replace(regexp_replace(a.division_titre, '^article', 'article', 'i'), 'PREMIER', 'premier')
        ELSE replace(regexp_replace(a.division_titre, '^article', 'Article', 'i'), 'PREMIER', 'premier')
    END                                                  AS article,
    i.issue,
    i.date_depot,
    CASE WHEN a.organe_examen = 'AN' THEN 'seance' ELSE 'commission' END AS instance,
    o.uid::text                                          AS organe_uid,
    o.libelle                                            AS organe_libelle,
    i.type_auteur,
    ac.uid::text                                         AS acteur_uid,
    NULLIF(concat_ws(' ', ac.prenom, ac.nom), '')        AS auteur,
    g.code::text                                         AS groupe_code,
    ds.uid::text                                         AS dossier_uid,
    ds.titre                                             AS dossier_titre,
    a.amendement_parent_uid IS NOT NULL                  AS est_sous_amendement,
    a.credits IS NOT NULL                                AS a_credits
FROM mv_amendements_issues i
         JOIN amendements a ON a.uid = i.uid
         LEFT JOIN organes o ON o.uid = substring(i.uid FROM 'L[0-9]+(PO[0-9]+)')
         LEFT JOIN acteurs ac ON ac.uid = i.acteur_uid
         LEFT JOIN ref_groupes g ON g.groupe_id = i.groupe_uid
         LEFT JOIN documents_parlementaires d ON d.uid = i.texte_leg_ref
         LEFT JOIN dossier_parlementaire ds ON ds.uid = d.dossier_ref;

CREATE UNIQUE INDEX IF NOT EXISTS mv_amendements_liste_uq ON mv_amendements_liste (uid);
CREATE INDEX IF NOT EXISTS mv_amendements_liste_date_idx ON mv_amendements_liste (legislature, date_depot DESC NULLS LAST, uid DESC);
CREATE INDEX IF NOT EXISTS mv_amendements_liste_dossier_idx ON mv_amendements_liste (legislature, dossier_uid);
