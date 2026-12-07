jest.mock("../../_common/infrastructure/db/pool", () => ({ writerPool: { query: jest.fn(), connect: jest.fn(), end: jest.fn() } }));
jest.mock("../../_common/infrastructure/db/sqlRunner", () => ({ runSqlFile: jest.fn() }));
jest.mock("../../_common/infrastructure/db/viewFingerprint", () => ({
    readViewStates: jest.fn(),
    stampView: jest.fn(),
    fileFingerprint: jest.fn(() => "sql-md5:0123456789abcdef0123456789abcdef"),
}));
jest.mock("../../_common/job/revalidateFrontCache", () => ({ revalidateFrontCacheFromEnv: jest.fn() }));
jest.mock("../registry", () => ({
    VIEW_REGISTRY: {
        mv_zeta: { domain: "groups", sqlPath: "zeta.sql" },
        agg_alpha: { domain: "acteurs", sqlPath: "alpha.sql" },
        Agg_beta: { domain: "acteurs", sqlPath: "beta.sql" },
    },
}));

import { Logger } from "../../../utils/logger";
import { writerPool } from "../../_common/infrastructure/db/pool";
import { runSqlFile } from "../../_common/infrastructure/db/sqlRunner";
import { readViewStates } from "../../_common/infrastructure/db/viewFingerprint";
import { revalidateFrontCacheFromEnv } from "../../_common/job/revalidateFrontCache";
import { main } from "./recreateView";

describe("recreateView (arguments)", () => {
    const argv = process.argv;
    let info: jest.SpyInstance;

    beforeEach(() => {
        process.exitCode = undefined;
        jest.clearAllMocks();
        info = jest.spyOn(Logger.prototype, "info").mockImplementation(() => {});
        jest.spyOn(Logger.prototype, "error").mockImplementation(() => {});
        jest.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
        process.argv = argv;
        process.exitCode = undefined;
        jest.restoreAllMocks();
    });

    const run = async (...args: string[]) => {
        process.argv = ["node", "recreateView.ts", ...args];
        await main();
    };

    it("sans nom de vue : échoue et liste les vues connues, triées", async () => {
        await run();

        expect(process.exitCode).toBe(1);
        expect(info).toHaveBeenCalledWith("Vues connues : agg_alpha, Agg_beta, mv_zeta");
        expect(writerPool.query).not.toHaveBeenCalled();
    });

    it("vue inconnue : échoue, liste les vues connues, ne touche à rien", async () => {
        await run("mv_inconnue", "--yes");

        expect(process.exitCode).toBe(1);
        expect(info).toHaveBeenCalledWith("Vues connues : agg_alpha, Agg_beta, mv_zeta");
        expect(writerPool.query).not.toHaveBeenCalled();
        expect(runSqlFile).not.toHaveBeenCalled();
    });

    it("sans --yes : dry-run, aucune action", async () => {
        await run("agg_alpha");

        expect(process.exitCode).toBeUndefined();
        expect(writerPool.query).not.toHaveBeenCalled();
        expect(runSqlFile).not.toHaveBeenCalled();
    });

    describe("avec --yes", () => {
        const client = { query: jest.fn(), release: jest.fn() };
        const states = (...existing: string[]) =>
            new Map(["mv_zeta", "agg_alpha", "Agg_beta"].map(name => [name, { exists: existing.includes(name), comment: null }]));

        beforeEach(() => {
            (writerPool.connect as jest.Mock).mockResolvedValue(client);
            (readViewStates as jest.Mock)
                .mockResolvedValueOnce(states("mv_zeta", "agg_alpha", "Agg_beta")) // avant le DROP
                .mockResolvedValueOnce(states("Agg_beta")); // après : agg_alpha et mv_zeta (dépendante) emportées
        });

        it("recrée la vue et sa dépendante dans l'ordre du registre, puis vide le cache du front", async () => {
            (revalidateFrontCacheFromEnv as jest.Mock).mockResolvedValue(true);

            await run("agg_alpha", "--yes");

            expect(client.query).toHaveBeenCalledWith("DROP MATERIALIZED VIEW IF EXISTS agg_alpha CASCADE;");
            expect((runSqlFile as jest.Mock).mock.calls.map(call => call[1])).toEqual(["zeta.sql", "alpha.sql"]);
            expect(client.query).toHaveBeenLastCalledWith("COMMIT");
            expect(revalidateFrontCacheFromEnv).toHaveBeenCalled();
            expect(process.exitCode).toBeUndefined();
        });

        it("code de sortie 1 si le front refuse de vider son cache", async () => {
            (revalidateFrontCacheFromEnv as jest.Mock).mockResolvedValue(false);

            await run("agg_alpha", "--yes");

            expect(process.exitCode).toBe(1);
        });
    });
});
