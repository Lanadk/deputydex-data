import { VIEW_REGISTRY } from "../registry";
import { main as creerTout } from "./trtAggregatCollecte-oneshot";
import { main as rafraichirTout } from "./trtAggregatCollecte";

const mockRun = jest.fn();
jest.mock("../../_common/job/PipelineJob", () => ({ PipelineJob: jest.fn(() => ({ run: mockRun })) }));
jest.mock("../../_common/infrastructure/db/pool", () => ({ writerPool: { end: jest.fn() } }));

const vuesTraitees = (): string[] =>
    mockRun.mock.calls.flatMap(([steps]) => (steps as { viewName?: string }[]).map((step) => step.viewName ?? ""));

describe.each([
    ["création", creerTout],
    ["rafraîchissement", rafraichirTout],
])("%s de toutes les agrégations", (_nom, main) => {
    beforeEach(() => mockRun.mockClear());

    it("traite chaque vue du registre", async () => {
        await main();

        expect(vuesTraitees()).toEqual(expect.arrayContaining(Object.keys(VIEW_REGISTRY)));
    });
});
