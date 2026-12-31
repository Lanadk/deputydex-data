import * as fs from 'fs';
import * as path from 'path';
import { Amendement, AmendementCoAuteur } from './entities/Amendement.entity';
import { IExtractor } from '../../infrastructure/IExtractor';
import { extractNilableValue } from "../../infrastructure/impl/xml-nil.utils";
import { computeRowHash } from "../../../../utils/hash";
import { extractCredits } from './AmendementCredits';

export class AmendementExtractor implements IExtractor {
    constructor(private readonly legislatureSnapshot: number) {}

    private amendements: Amendement[] = [];
    private coAuteurs: AmendementCoAuteur[] = [];
    private errors: Array<{ file: string; error: string }> = [];

    async processFile(filePath: string): Promise<void> {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            const data = JSON.parse(content);
            this.extractData(data);
        } catch (error) {
            this.errors.push({
                file: path.basename(filePath),
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    getTables(): Record<string, any[]> {
        return {
            amendements: this.amendements,
            amendementsCoAuteurs: this.coAuteurs
        };
    }

    getErrors(): Array<{ file: string; error: string }> {
        return this.errors;
    }

    clearTables(): void {
        this.amendements = [];
        this.coAuteurs = [];
    }

    private extractData(data: any): void {
        const amend = data.amendement || data;
        if (!amend.uid) throw new Error('Missing uid');
        // Une archive ne contient que les amendements de sa législature. Un fichier
        // d'une autre législature est un reliquat (ancienne extraction dans le même
        // dossier) : le garder recopierait ses lignes avec une législature d'archive
        // fausse, et ses co-signatures périmées.
        if (amend.legislature && Number(amend.legislature) !== this.legislatureSnapshot) {
            throw new Error(`Amendement de la législature ${amend.legislature} dans l'archive ${this.legislatureSnapshot} : ignoré`);
        }

        const identification = amend.identification || {};
        const auteur = amend.signataires?.auteur || {};
        const division = amend.pointeurFragmentTexte?.division || {};
        const alinea = amend.pointeurFragmentTexte?.amendementStandard?.alinea || {};
        const cycle = amend.cycleDeVie || {};
        const etat = cycle.etatDesTraitements?.etat || {};
        const sousEtat = cycle.etatDesTraitements?.sousEtat || {};

        const amendementData = {
            uid: amend.uid,
            chronotag: amend.chronotag || null,
            legislature: amend.legislature || null,

            numero_long: identification.numeroLong || null,
            numero_ordre: identification.numeroOrdreDepot || null,
            numero_rect: identification.numeroRect || null,
            organe_examen: identification.prefixeOrganeExamen || null,

            examen_ref: amend.examenRef || null,
            texte_leg_ref: amend.texteLegislatifRef || null,
            amendement_parent_uid: extractNilableValue(amend.amendementParentRef),
            discussion_identique_id: amend.discussionIdentique?.idDiscussion || null,

            acteur_uid: extractNilableValue(auteur.acteurRef),
            groupe_politique_ref: extractNilableValue(auteur.groupePolitiqueRef),
            type_auteur: auteur.typeAuteur || null,

            division_titre: division.titre || null,
            division_type: division.type || null,
            division_avant_apres: division.avant_A_Apres || null,
            division_url: extractNilableValue(division.urlDivisionTexteVise),
            alinea_numero: alinea.numero || null,

            dispositif: amend.corps?.contenuAuteur?.dispositif || null,
            expose_sommaire: amend.corps?.contenuAuteur?.exposeSommaire || null,
            credits: extractCredits(amend.corps?.contenuAuteur),

            date_depot: extractNilableValue(cycle.dateDepot) || null,
            date_publication: extractNilableValue(cycle.datePublication) || null,
            date_sort: extractNilableValue(cycle.dateSort),
            sort: extractNilableValue(cycle.sort),
            etat_code: etat.code || null,
            etat_libelle: etat.libelle || null,
            sous_etat_code: sousEtat.code || null,
            sous_etat_libelle: sousEtat.libelle || null,

            article99: amend.article99 === 'true' ? true
                : amend.article99 === 'false' ? false : null,

            legislature_snapshot: this.legislatureSnapshot
        };

        this.amendements.push({
            ...amendementData,
            row_hash: computeRowHash(amendementData)
        });

        this.extractCoAuteurs(amend.uid, amend.signataires);
    }

    private extractCoAuteurs(amendementUid: string, signataires: any): void {
        const raw = signataires?.cosignataires?.acteurRef;
        if (!raw) return;

        const list: string[] = Array.isArray(raw) ? raw : [raw];

        for (const acteurUid of list) {
            if (typeof acteurUid === 'string' && acteurUid.trim()) {
                const obj = {
                    amendement_uid: amendementUid,
                    acteur_uid: acteurUid,
                    legislature_snapshot: this.legislatureSnapshot
                };

                this.coAuteurs.push({
                    ...obj,
                    row_hash: computeRowHash(obj)
                });
            }
        }
    }
}