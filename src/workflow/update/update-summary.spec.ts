import { buildUpdateSummary, MonitoredDownload } from "./update-summary";

const startedAt = new Date("2026-12-31T05:00:00Z");
const duringRun = new Date("2026-12-31T05:01:00Z");
const previousRun = new Date("2026-12-30T05:01:00Z");

function makeDownload(
    code: string,
    lastDownloadAt: Date | null,
    fileName: string | null = `${code}.zip`
): MonitoredDownload {
    return { fileName, lastDownloadAt, source: { domain: { code }, legislature: { number: 17 } } };
}

describe("buildUpdateSummary", () => {
    it("reports a success when every download of the run succeeded", () => {
        expect(buildUpdateSummary(3587, startedAt, [], [makeDownload("scrutins", duringRun)])).toEqual({
            level: "success",
            message: "🎉 Update completed in 3587s",
        });
    });

    it("warns that nothing is new when every download of the run failed", () => {
        const summary = buildUpdateSummary(
            3587,
            startedAt,
            [makeDownload("scrutins", duringRun), makeDownload("amendements", duringRun)],
            [makeDownload("debats", previousRun)]
        );

        expect(summary.level).toBe("warn");
        expect(summary.message).toContain("AUCUNE donnée nouvelle : 2 téléchargement(s) en échec");
        expect(summary.message).toContain("scrutins.zip (scrutins, L17), amendements.zip (amendements, L17)");
    });

    it("warns about partial data when only some downloads failed", () => {
        const summary = buildUpdateSummary(
            60,
            startedAt,
            [makeDownload("scrutins", duringRun)],
            [makeDownload("debats", duringRun)]
        );

        expect(summary.level).toBe("warn");
        expect(summary.message).toContain("données partielles, 1 fichier(s) à jour : 1 téléchargement(s) en échec");
    });

    it("ignores failures left by a previous run or never attempted", () => {
        const failed = [makeDownload("scrutins", previousRun), makeDownload("debats", null)];

        expect(buildUpdateSummary(60, startedAt, failed, []).level).toBe("success");
    });

    it("still reports a failure whose file name is unknown", () => {
        const summary = buildUpdateSummary(60, startedAt, [makeDownload("scrutins", duringRun, null)], []);

        expect(summary.message).toContain("fichier inconnu (scrutins, L17)");
    });
});
