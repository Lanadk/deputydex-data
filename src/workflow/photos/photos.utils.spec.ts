import { appendToReferential, buildPhotoPath, readReferential, buildOfficialPhotoUrl } from "./photos.utils";

describe("photos des députés", () => {
    it("déduit l'adresse officielle et le chemin de l'identifiant", () => {
        expect(buildOfficialPhotoUrl(15, "PA721908")).toBe("https://www2.assemblee-nationale.fr/static/tribun/15/photos/721908.jpg");
        expect(buildPhotoPath(15, "PA1", "Jean-Luc", "de La Tour")).toBe("/tribun/15/photos_deputes_nobg/1_Jean-Luc_de_La_Tour.png");
        expect(buildPhotoPath(15, "PA2", "Hélène", "D'Arc")).toBe("/tribun/15/photos_deputes_nobg/2_Hélène_D_Arc.png");
    });

    it("ajoute les nouvelles lignes, complète les chemins « null » et reste stable au second passage", () => {
        const sql = appendToReferential("", [{ acteurUid: "PA1", legislature: 17, photoPath: "null" }], "2026-01-01");
        const rows = [
            { acteurUid: "PA1", legislature: 17, photoPath: "/a.png" },
            { acteurUid: "PA2", legislature: 15, photoPath: "/b.png" },
        ];
        const completed = appendToReferential(sql, rows, "2026-01-02");

        expect(readReferential(completed)).toEqual([
            { id: 1, acteurUid: "PA1", legislature: 17, photoPath: "/a.png" },
            { id: 2, acteurUid: "PA2", legislature: 15, photoPath: "/b.png" },
        ]);
        expect(appendToReferential(completed, rows, "2026-01-03")).toBe(completed);
    });
});
