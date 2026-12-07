// Le registre importe les jobs d'aggregat, qui ouvrent le pool : pas de base en test unitaire.
jest.mock("../../_common/infrastructure/db/pool", () => ({ writerPool: {} }));
jest.mock("../../_common/infrastructure/db/sqlRunner", () => ({ runSqlFile: jest.fn() }));

import { Pool } from "pg";
import { runSqlFile } from "../../_common/infrastructure/db/sqlRunner";
import { VIEW_REGISTRY } from "../registry";
import contract from "./front-views.contract.json";
import { contractViolations, readViewColumns, withFreshViews } from "./frontContract";

describe("readViewColumns", () => {
    it("regroupe les colonnes par vue", async () => {
        const executor = {
            query: jest.fn().mockResolvedValue({
                rows: [
                    { view_name: "agg_a", column_name: "code", column_type: "character varying" },
                    { view_name: "agg_a", column_name: "nb", column_type: "integer" },
                    { view_name: "agg_b", column_name: "mois", column_type: "date" },
                ],
            }),
        };

        const columns = await readViewColumns(executor as unknown as Pool, ["agg_a", "agg_b"]);

        expect(columns).toEqual({ agg_a: { code: "character varying", nb: "integer" }, agg_b: { mois: "date" } });
        expect(executor.query).toHaveBeenCalledWith(expect.stringContaining("format_type(a.atttypid, NULL)"), [["agg_a", "agg_b"]]);
    });
});

describe("withFreshViews", () => {
    const registry = { agg_a: { domain: "d", sqlPath: "a.sql" }, agg_b: { domain: "d", sqlPath: "b.sql" } };
    const client = { query: jest.fn(), release: jest.fn() };
    const pool = { connect: jest.fn().mockResolvedValue(client) } as unknown as Pool;
    const statements = () => client.query.mock.calls.map(call => call[0] as string);

    beforeEach(() => {
        jest.clearAllMocks();
        client.query.mockImplementation(async (sql: string) =>
            sql.includes("pg_tables") ? { rows: [{ name: "deputes" }, { name: 'bizarre"nom' }] } : { rows: [] });
    });

    it("copie vide des tables dans un schéma jetable, vues dans l'ordre du registre, puis ROLLBACK", async () => {
        const result = await withFreshViews(pool, registry, async () => "lu");

        expect(result).toBe("lu");
        const sql = statements();
        const schema = /^CREATE SCHEMA (\S+)$/.exec(sql[1])![1];
        expect(sql[0]).toBe("BEGIN");
        expect(sql).toContain(`CREATE TABLE ${schema}."deputes" (LIKE public."deputes")`);
        expect(sql).toContain(`CREATE TABLE ${schema}."bizarre""nom" (LIKE public."bizarre""nom")`);
        expect(sql).toContain(`SET LOCAL search_path = ${schema}, public`);
        expect((runSqlFile as jest.Mock).mock.calls.map(call => call[1])).toEqual(["a.sql", "b.sql"]);
        expect(sql[sql.length - 1]).toBe("ROLLBACK");
        expect(client.release).toHaveBeenCalled();
    });

    it("ROLLBACK et libération du client même si un .sql échoue", async () => {
        (runSqlFile as jest.Mock).mockRejectedValueOnce(new Error("colonne inexistante"));

        await expect(withFreshViews(pool, registry, async () => "lu")).rejects.toThrow("colonne inexistante");

        expect(statements()[statements().length - 1]).toBe("ROLLBACK");
        expect(client.release).toHaveBeenCalled();
    });
});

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
