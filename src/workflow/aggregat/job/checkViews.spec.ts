jest.mock("../../_common/infrastructure/db/pool", () => ({ writerPool: { query: jest.fn(), end: jest.fn() } }));
jest.mock("../registry", () => ({ VIEW_REGISTRY: {} }));

import { classifyView, fixCommands, ViewCheck, ViewStatus } from "./checkViews";

describe("checkViews", () => {
    const expected = `sql-sha256:${"0".repeat(64)}`;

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
            expect(classifyView(expected, { exists: true, comment: `sql-sha256:${"f".repeat(64)}` })).toBe("stale");
        });
    });

    describe("fixCommands", () => {
        const check = (viewName: string, status: ViewStatus): ViewCheck => ({ viewName, domain: "deputes", status });

        it("rien à lancer quand tout est à jour", () => {
            expect(fixCommands([check("agg_a", "up_to_date")])).toEqual([]);
        });

        it("une seule commande, syncViews, dès qu'une vue est en retard, inconnue ou absente", () => {
            for (const status of ["stale", "unknown", "missing"] as ViewStatus[]) {
                expect(fixCommands([check("agg_a", status), check("agg_b", "up_to_date")])).toEqual([
                    "npx ts-node src/workflow/aggregat/job/syncViews.ts --yes",
                ]);
            }
        });

        it("syncViews aussi quand une vue retirée du registre est encore en base", () => {
            expect(fixCommands([check("agg_a", "up_to_date")], ["agg_retiree"])).toEqual([
                "npx ts-node src/workflow/aggregat/job/syncViews.ts --yes",
            ]);
        });
    });
});
