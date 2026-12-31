import { runDomainAggregation } from "../domainAggregation";
import { main } from "./aggregation";

jest.mock("../domainAggregation", () => ({ runAsCli: jest.fn(), runDomainAggregation: jest.fn() }));

describe("rafraîchissement des vues des amendements", () => {
    it("rafraîchit la vue des issues avant celles qui la lisent", async () => {
        await main();

        expect(runDomainAggregation).toHaveBeenCalledWith("refresh", "amendements", expect.any(Array));
        const views = jest.mocked(runDomainAggregation).mock.calls[0]![2];
        expect(views[0]).toBe("mv_amendements_issues");
    });
});