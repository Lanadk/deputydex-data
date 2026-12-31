-- =====================================================
-- AMENDEMENTS SNAPSHOT → FINAL SYNC SCRIPT
-- =====================================================

BEGIN;

-- =====================================================
-- AMENDEMENTS
-- =====================================================

INSERT INTO amendements (
    uid,
    chronotag,
    legislature,

    numero_long,
    numero_ordre,
    numero_rect,
    organe_examen,

    examen_ref,
    texte_leg_ref,
    amendement_parent_uid,
    discussion_identique_id,

    acteur_uid,
    groupe_politique_ref,
    type_auteur,

    division_titre,
    division_type,
    division_avant_apres,
    division_url,
    alinea_numero,

    dispositif,
    expose_sommaire,
    credits,

    date_depot,
    date_publication,
    date_sort,
    sort,
    etat_code,
    etat_libelle,
    sous_etat_code,
    sous_etat_libelle,

    article99,

    row_hash,
    legislature_snapshot
)
SELECT
    uid,
    chronotag,
    legislature,

    numero_long,
    numero_ordre,
    numero_rect,
    organe_examen,

    examen_ref,
    texte_leg_ref,
    amendement_parent_uid,
    discussion_identique_id,

    acteur_uid,
    groupe_politique_ref,
    type_auteur,

    division_titre,
    division_type,
    division_avant_apres,
    division_url,
    alinea_numero,

    dispositif,
    expose_sommaire,
    credits,

    date_depot,
    date_publication,
    date_sort,
    sort,
    etat_code,
    etat_libelle,
    sous_etat_code,
    sous_etat_libelle,

    article99,

    row_hash,
    legislature_snapshot
FROM amendements_snapshot
ON CONFLICT (uid) DO UPDATE SET
                                chronotag = EXCLUDED.chronotag,
                                legislature = EXCLUDED.legislature,

                                numero_long = EXCLUDED.numero_long,
                                numero_ordre = EXCLUDED.numero_ordre,
                                numero_rect = EXCLUDED.numero_rect,
                                organe_examen = EXCLUDED.organe_examen,

                                examen_ref = EXCLUDED.examen_ref,
                                texte_leg_ref = EXCLUDED.texte_leg_ref,
                                amendement_parent_uid = EXCLUDED.amendement_parent_uid,
                                discussion_identique_id = EXCLUDED.discussion_identique_id,

                                acteur_uid = EXCLUDED.acteur_uid,
                                groupe_politique_ref = EXCLUDED.groupe_politique_ref,
                                type_auteur = EXCLUDED.type_auteur,

                                division_titre = EXCLUDED.division_titre,
                                division_type = EXCLUDED.division_type,
                                division_avant_apres = EXCLUDED.division_avant_apres,
                                division_url = EXCLUDED.division_url,
                                alinea_numero = EXCLUDED.alinea_numero,

                                dispositif = EXCLUDED.dispositif,
                                expose_sommaire = EXCLUDED.expose_sommaire,
                                credits = EXCLUDED.credits,

                                date_depot = EXCLUDED.date_depot,
                                date_publication = EXCLUDED.date_publication,
                                date_sort = EXCLUDED.date_sort,
                                sort = EXCLUDED.sort,

                                etat_code = EXCLUDED.etat_code,
                                etat_libelle = EXCLUDED.etat_libelle,
                                sous_etat_code = EXCLUDED.sous_etat_code,
                                sous_etat_libelle = EXCLUDED.sous_etat_libelle,

                                article99 = EXCLUDED.article99,

                                row_hash = EXCLUDED.row_hash,
                                legislature_snapshot = EXCLUDED.legislature_snapshot
WHERE amendements.row_hash IS DISTINCT FROM EXCLUDED.row_hash;

-- =====================================================
-- CO-AUTEURS
-- =====================================================
-- Clé métier (amendement, co-auteur) : quand le row_hash d'un couple change
-- (autre législature d'archive, contenu modifié), la ligne est mise à jour.
-- Un conflit sur row_hash seul laissait l'ancienne ligne et en ajoutait une
-- seconde.

INSERT INTO amendements_co_auteurs (
    amendement_uid,
    acteur_uid,
    row_hash,
    legislature_snapshot
)
SELECT
    amendement_uid,
    acteur_uid,
    row_hash,
    legislature_snapshot
FROM amendements_co_auteurs_snapshot
ON CONFLICT (amendement_uid, acteur_uid) DO UPDATE SET
    row_hash = EXCLUDED.row_hash,
    legislature_snapshot = EXCLUDED.legislature_snapshot
-- La législature est comparée en plus du hash : d'anciennes synchros ont
-- laissé des lignes au hash à jour mais à la législature d'archive fausse.
WHERE (amendements_co_auteurs.row_hash, amendements_co_auteurs.legislature_snapshot)
      IS DISTINCT FROM (EXCLUDED.row_hash, EXCLUDED.legislature_snapshot);

-- Co-signatures retirées : un amendement importé arrive avec sa liste complète
-- de co-signataires, donc un couple absent du snapshot n'existe plus à la
-- source (co-signature retirée, ou ligne venue d'un fichier périmé).
-- Garde-fou : rien n'est supprimé si aucun co-auteur n'a été importé
-- (fichier de co-auteurs manquant ou vide), ce qui viderait la table.
DELETE FROM amendements_co_auteurs c
USING amendements_snapshot a
WHERE c.amendement_uid = a.uid
  AND EXISTS (SELECT 1 FROM amendements_co_auteurs_snapshot)
  AND NOT EXISTS (
      SELECT 1 FROM amendements_co_auteurs_snapshot s
      WHERE s.amendement_uid = c.amendement_uid
        AND s.acteur_uid = c.acteur_uid
  );

COMMIT;