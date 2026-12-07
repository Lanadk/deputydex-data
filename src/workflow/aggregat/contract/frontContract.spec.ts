// Le registre importe les jobs d'aggregat, qui ouvrent le pool : pas de base en test unitaire.
jest.mock("../../_common/infrastructure/db/pool", () => ({ writerPool: {} }));

import { VIEW_REGISTRY } from "../registry";
import contract from "./front-views.contract.json";
import { contractViolations } from "./frontContract";

describe("front-views.contract.json", () => {
    it("ne cite que des vues du registre (sinon le test d'intégration ne les crée pas)", () => {
        expect(Object.keys(contract).filter(viewName => !VIEW_REGISTRY[viewName])).toEqual([]);
    });
});

describe("contractViolations", () => {
    const contract = { agg_a: { code: "text", nb: "integer" } };

    it("contrat respecté : aucune violation, les colonnes en plus sont libres", () => {
        expect(contractViolations(contract, { agg_a: { code: "text", nb: "integer", autre: "numeric" } })).toEqual([]);
    });

    it("vue absente", () => {
        expect(contractViolations(contract, {})).toEqual(["agg_a : vue absente"]);
    });

    it("colonne renommée ou supprimée", () => {
        expect(contractViolations(contract, { agg_a: { code: "text", nombre: "integer" } })).toEqual([
            "agg_a.nb : colonne absente (attendue en integer)",
        ]);
    });

    it("type changé (ex. COUNT → bigint)", () => {
        expect(contractViolations(contract, { agg_a: { code: "text", nb: "bigint" } })).toEqual([
            "agg_a.nb : type bigint, le front attend integer",
        ]);
    });
});
