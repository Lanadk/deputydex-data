jest.mock("../../_common/infrastructure/db/pool", () => ({ writerPool: { query: jest.fn(), end: jest.fn() } }));
jest.mock("../registry", () => ({ VIEW_REGISTRY: {} }));

import { classifyView, fixCommands, ViewCheck, ViewStatus } from "./checkViews";

describe("checkViews", () => {
    const expected = "sql-md5:0123456789abcdef0123456789abcdef";

    describe("classifyView", () => {
        it("absente : la vue n'existe pas en base", () => {
            expect(classifyView(expected, undefined)).toBe("missing");
            expect(classifyView(expected, { exists: false, comment: null })).toBe("missing");
        });

        it("empreinte inconnue : vue sans commentaire ou avec un autre commentaire", () => {
            expect(classifyView(expected, { exists: true, comment: null })).toBe("unknown");
            expect(classifyView(expected, { exists: true, comment: "créée à la main" })).toBe("unknown");
        });

        it("à jour : l'empreinte en base est celle du .sql", () => {
            expect(classifyView(expected, { exists: true, comment: expected })).toBe("up_to_date");
        });

        it("en retard : l'empreinte en base est celle d'un ancien .sql", () => {
            expect(classifyView(expected, { exists: true, comment: "sql-md5:ffffffffffffffffffffffffffffffff" })).toBe("stale");
        });
    });

    describe("fixCommands", () => {
        const check = (viewName: string, status: ViewStatus): ViewCheck => ({ viewName, domain: "deputes", status });

        it("rien à lancer quand tout est à jour", () => {
            expect(fixCommands([check("agg_a", "up_to_date")])).toEqual([]);
        });

        it("recrée en une commande les vues en retard et d'empreinte inconnue, dans l'ordre du registre", () => {
            expect(fixCommands([check("agg_a", "stale"), check("agg_b", "up_to_date"), check("agg_c", "unknown")])).toEqual([
                "npx ts-node src/workflow/aggregat/job/recreateView.ts agg_a agg_c --yes",
            ]);
        });

        it("crée les vues absentes avec le one-shot", () => {
            expect(fixCommands([check("agg_a", "missing"), check("agg_b", "stale")])).toEqual([
                "npx ts-node src/workflow/aggregat/job/recreateView.ts agg_b --yes",
                "npx ts-node src/workflow/aggregat/job/trtAggregatCollecte-oneshot.ts",
            ]);
        });
    });
});
