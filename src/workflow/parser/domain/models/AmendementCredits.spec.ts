import { extractCredits } from './AmendementCredits';

const NIL = { '@xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance', '@xsi:nil': 'true' };

const programme = (libelle: string, amount: string, lignesCredits: unknown = NIL) => ({
    libelle,
    autorisationEngagement: amount,
    creditPaiement: amount,
    action: 'modification',
    lignesCredits,
});

describe('extractCredits', () => {
    it('reads the programmes of a finance bill and computes the balance', () => {
        const credits = extractCredits({
            dispositifAmdtCreditPLF: {
                listeProgrammes: { programme: [programme('Création', '500000'), programme('Patrimoines', '-300000')] },
            },
        });

        expect(credits).toEqual({
            programmes: [
                { libelle: 'Création', action: 'modification', ae: 500000, cp: 500000, lignes: [] },
                { libelle: 'Patrimoines', action: 'modification', ae: -300000, cp: -300000, lignes: [] },
            ],
            solde_ae: 200000,
            solde_cp: 200000,
        });
    });

    it('nets additional and cancelled credits of an amending finance bill', () => {
        const credits = extractCredits({
            dispositifAmdtCreditPLFR: {
                listeProgrammes: {
                    programme: {
                        libelle: 'Handicap et dépendance',
                        autorisationEngagementSupplementaire: '0',
                        autorisationEngagementAnnule: '100',
                        creditPaiementSupplementaire: '30',
                        creditPaiementAnnule: '10',
                        action: 'création',
                        lignesCredits: NIL,
                    },
                },
            },
        });

        expect(credits?.programmes).toEqual([
            { libelle: 'Handicap et dépendance', action: 'création', ae: -100, cp: 20, lignes: [] },
        ]);
    });

    it('keeps the detail lines of a programme out of the balance', () => {
        const credits = extractCredits({
            dispositifAmdtCreditPLF: {
                listeProgrammes: {
                    programme: programme('Enseignement privé', '-280', { ligneCredit: programme('dont titre 2', '-280') }),
                },
            },
        });

        expect(credits?.programmes[0]?.lignes).toEqual([{ libelle: 'dont titre 2', ae: -280, cp: -280 }]);
        expect(credits?.solde_ae).toBe(-280);
    });

    it.each([
        ['a written amendement', { dispositif: '<p>Supprimer cet article.</p>' }],
        ['a nil table', { dispositifAmdtCreditPLF: NIL }],
        ['a table without programme', { dispositifAmdtCreditPLF: { cpEgalAe: 'true' } }],
        ['a nil programme', { dispositifAmdtCreditPLF: { listeProgrammes: { programme: NIL } } }],
        ['a missing content', undefined],
    ])('returns null for %s', (_label, contenuAuteur) => {
        expect(extractCredits(contenuAuteur)).toBeNull();
    });
});
