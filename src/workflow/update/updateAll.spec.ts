import { existsSync } from "fs";
import path from "path";
import { main, runCommand, UPDATE_STEPS } from "./updateAll";

const srcDir = path.resolve(__dirname, "../..");

describe("updateAll", () => {
    it.each(UPDATE_STEPS.map(step => [step.label, step.script]))(
        "step %s points to an existing script (%s)",
        (_label, script) => {
            expect(existsSync(path.join(srcDir, script))).toBe(true);
        }
    );

    it("runs the import with --auto-cleanup (no interactive confirm in cron)", () => {
        const importStep = UPDATE_STEPS.find(step => step.script.includes("trtImportCollecte"));
        expect(importStep?.args).toContain("--auto-cleanup");
    });

    it("revalidates then warms the front cache once the data and the update date are in the DB, then checks the views last", () => {
        expect(UPDATE_STEPS.slice(-3).map(step => step.script)).toEqual([
            "workflow/_common/job/revalidateFrontCache.ts",
            "workflow/_common/job/warmFrontCache.ts",
            "workflow/aggregat/job/checkViews.ts",
        ]);
    });

    it("refreshes views instead of the non-idempotent one-shot creation", () => {
        expect(UPDATE_STEPS.some(step => step.script.includes("oneshot"))).toBe(false);
    });
});

describe("updateAll alerting", () => {
    const steps = [
        { label: "Download", script: "a.ts" },
        { label: "Import", script: "b.ts" },
        { label: "Aggregat", script: "c.ts" },
    ];

    beforeEach(() => {
        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
        jest.restoreAllMocks();
        process.exitCode = 0;
    });

    it("notifies the failing step with the end of its log, and stops there", async () => {
        const run = jest.fn(async (step: { label: string }, onOutput: (chunk: string) => void) => {
            onOutput(`log de ${step.label}`);
            return step.label === "Import" ? { ok: false, reason: "exit code 1" } : { ok: true };
        });
        const notify = jest.fn().mockResolvedValue({ status: "sent" });

        await main({ steps, run, notify });

        expect(run).toHaveBeenCalledTimes(2);
        expect(notify).toHaveBeenCalledTimes(1);
        const [, success, body] = notify.mock.calls[0];
        expect(success).toBe(false);
        expect(body).toContain("Import failed");
        expect(body).toContain("log de Import");
        expect(body).not.toContain("log de Download");
        expect(process.exitCode).toBe(1);
    });

    it("notifies success once every step passed", async () => {
        const notify = jest.fn().mockResolvedValue({ status: "sent" });

        await main({ steps, run: async () => ({ ok: true }), notify });

        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify.mock.calls[0][1]).toBe(true);
    });

    it("captures the output and the exit code of a real process", async () => {
        jest.spyOn(process.stderr, "write").mockImplementation(() => true);
        let output = "";

        const result = await runCommand(process.execPath, ["-e", "console.error('boom'); process.exit(3)"], chunk => {
            output += chunk;
        });

        expect(result).toEqual({ ok: false, reason: "exit code 3" });
        expect(output).toContain("boom");
    });
});