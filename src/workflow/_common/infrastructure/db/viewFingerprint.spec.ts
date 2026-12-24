import { sqlFingerprint, stampView } from "./viewFingerprint";

describe("viewFingerprint", () => {
    describe("sqlFingerprint", () => {
        it("préfixe le SHA-256 du SQL", () => {
            expect(sqlFingerprint("SELECT 1;")).toMatch(/^sql-sha256:[0-9a-f]{64}$/);
        });

        it("ignore les fins de ligne : un checkout CRLF donne la même empreinte qu'en LF", () => {
            expect(sqlFingerprint("SELECT 1\r\nFROM t;\r\n")).toBe(sqlFingerprint("SELECT 1\nFROM t;\n"));
        });

        it("ignore les balises d'étape : baliser un .sql ne met pas sa vue en retard", () => {
            expect(sqlFingerprint("SELECT 1\n  -- [etape:taux]\nFROM t\n  -- [/etape:taux]\n;")).toBe(sqlFingerprint("SELECT 1\nFROM t\n;"));
        });

        it("change dès que le SQL change", () => {
            expect(sqlFingerprint("SELECT 1;")).not.toBe(sqlFingerprint("SELECT 2;"));
        });
    });

    describe("stampView", () => {
        const executor = { query: jest.fn() };
        const fingerprint = sqlFingerprint("SELECT 1;");

        beforeEach(() => executor.query.mockReset());

        it("écrit l'empreinte en commentaire de la vue", async () => {
            await stampView(executor as never, "agg_x", fingerprint);

            expect(executor.query).toHaveBeenCalledWith(`COMMENT ON MATERIALIZED VIEW agg_x IS '${fingerprint}';`);
        });

        it("refuse un nom de vue qui n'est pas un identifiant simple", async () => {
            await expect(stampView(executor as never, "agg_x; DROP TABLE t", fingerprint)).rejects.toThrow(/Nom de vue invalide/);
            expect(executor.query).not.toHaveBeenCalled();
        });

        it("refuse une empreinte mal formée", async () => {
            await expect(stampView(executor as never, "agg_x", "x' OR '1")).rejects.toThrow(/Empreinte invalide/);
            expect(executor.query).not.toHaveBeenCalled();
        });
    });
});
