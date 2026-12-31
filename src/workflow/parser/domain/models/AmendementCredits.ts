import { AmendementCredits, CreditMontants, CreditProgramme } from './entities/Amendement.entity';
import { asArray } from '../../infrastructure/impl/utils';

type RawNode = Record<string, unknown>;

const isNode = (value: unknown): value is RawNode => typeof value === 'object' && value !== null;

function toAmount(value: unknown): number {
    const amount = Number(value ?? 0);
    return Number.isFinite(amount) ? amount : 0;
}

/**
 * Variation nette d'une ligne. Un projet de loi de finances la donne telle quelle ;
 * un texte rectificatif sépare crédits supplémentaires et crédits annulés.
 */
function netAmount(node: RawNode, field: 'autorisationEngagement' | 'creditPaiement'): number {
    if (node[field] !== undefined) return toAmount(node[field]);
    return toAmount(node[`${field}Supplementaire`]) - toAmount(node[`${field}Annule`]);
}

function toMontants(node: RawNode): CreditMontants {
    return {
        libelle: String(node.libelle ?? ''),
        ae: netAmount(node, 'autorisationEngagement'),
        cp: netAmount(node, 'creditPaiement'),
    };
}

function toProgramme(node: RawNode): CreditProgramme {
    const lignes = isNode(node.lignesCredits) ? asArray(node.lignesCredits.ligneCredit) : [];
    return {
        ...toMontants(node),
        action: typeof node.action === 'string' ? node.action : null,
        lignes: lignes.filter(isNode).map(toMontants),
    };
}

/**
 * Tableau de crédits d'un amendement budgétaire, ou null pour un amendement rédigé.
 * Le solde est refait depuis les programmes : la source le place à deux endroits
 * différents selon le type de texte.
 */
export function extractCredits(contenuAuteur: unknown): AmendementCredits | null {
    if (!isNode(contenuAuteur)) return null;
    const table = [contenuAuteur.dispositifAmdtCreditPLF, contenuAuteur.dispositifAmdtCreditPLFR]
        .find((node) => isNode(node) && isNode(node.listeProgrammes));
    if (!isNode(table) || !isNode(table.listeProgrammes)) return null;

    // Une liste vide est un nœud « nil », sans libellé.
    const programmes = asArray(table.listeProgrammes.programme)
        .filter((node): node is RawNode => isNode(node) && 'libelle' in node)
        .map(toProgramme);
    if (programmes.length === 0) return null;

    return {
        programmes,
        solde_ae: programmes.reduce((total, programme) => total + programme.ae, 0),
        solde_cp: programmes.reduce((total, programme) => total + programme.cp, 0),
    };
}
