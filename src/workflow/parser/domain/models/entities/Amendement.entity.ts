export interface CreditMontants {
    libelle: string;
    /** Autorisations d'engagement, en euros : variation nette. */
    ae: number;
    /** Crédits de paiement, en euros : variation nette. */
    cp: number;
}

export interface CreditProgramme extends CreditMontants {
    /** modification, création ou suppression du programme. */
    action: string | null;
    /** Détail d'un programme (« dont titre 2 »). */
    lignes: CreditMontants[];
}

/** Tableau d'un amendement de crédits : il tient lieu de dispositif. */
export interface AmendementCredits {
    programmes: CreditProgramme[];
    solde_ae: number;
    solde_cp: number;
}

export interface Amendement {
    uid: string;
    chronotag: string | null;
    legislature: string | null;

    // identification{}
    numero_long: string | null;
    numero_ordre: string | null;
    numero_rect: string | null;
    organe_examen: string | null; // prefixeOrganeExamen

    // refs
    examen_ref: string | null;
    texte_leg_ref: string | null;
    amendement_parent_uid: string | null; // amendement visé par un sous-amendement
    discussion_identique_id: string | null; // commun aux amendements identiques d'un texte

    // auteur principal (signataires.auteur)
    acteur_uid: string | null;
    groupe_politique_ref: string | null;
    type_auteur: string | null;

    // pointeurFragmentTexte
    division_titre: string | null;
    division_type: string | null;
    division_avant_apres: string | null;
    division_url: string | null; // chemin sur assemblee-nationale.fr
    alinea_numero: string | null;

    // corps.contenuAuteur
    dispositif: string | null;
    expose_sommaire: string | null;
    credits: AmendementCredits | null;

    // cycleDeVie
    date_depot: string | null;
    date_publication: string | null;
    date_sort: string | null;
    sort: string | null;
    etat_code: string | null;
    etat_libelle: string | null;
    sous_etat_code: string | null;
    sous_etat_libelle: string | null;

    // divers
    article99: boolean | null;

    row_hash: string;
    legislature_snapshot: number;
}

export interface AmendementCoAuteur {
    amendement_uid: string;
    acteur_uid: string;

    row_hash: string;
    legislature_snapshot: number;
}