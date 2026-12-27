import { ArchiveSource, skippedLegislatures } from "./archiveSkip";

const source = (legislature: number, domain: string, over: Partial<ArchiveSource> = {}): ArchiveSource => ({
    sourceId: legislature,
    legislature,
    domain,
    downloaded: true,
    checksum: "a",
    importedChecksum: "a",
    hasFiles: true,
    ...over,
});

describe("skippedLegislatures", () => {
    const scrutins = [source(15, "scrutins"), source(16, "scrutins"), source(17, "scrutins")];

    it("saute les législatures closes déjà importées, jamais la courante", () => {
        expect(skippedLegislatures(scrutins, "scrutins", 17, false)).toEqual([15, 16]);
    });

    it.each([
        ["jamais importée", { importedChecksum: null }],
        ["archive modifiée", { checksum: "b" }],
        ["copiée à la main, non marquée téléchargée", { downloaded: false }],
    ])("retraite toutes les closes du domaine si l'une est %s", (_cas, over) => {
        const sources = [source(15, "scrutins", over), source(16, "scrutins")];
        expect(skippedLegislatures(sources, "scrutins", 17, false)).toEqual([]);
    });

    it("ignore une source sans fichier (jamais téléchargée)", () => {
        const vide = { downloaded: false, checksum: null, importedChecksum: null, hasFiles: false };
        const sources = [source(15, "amendements", vide), source(16, "amendements")];
        expect(skippedLegislatures(sources, "amendements", 17, false)).toEqual([15, 16]);
    });

    it("attend les trois archives de questions", () => {
        const sources = [
            source(16, "questions_gouvernement"),
            source(16, "questions_ecrites", { importedChecksum: null }),
        ];
        expect(skippedLegislatures(sources, "questions", 17, false)).toEqual([]);
    });

    it("ne saute rien avec --force ou sans législature courante", () => {
        expect(skippedLegislatures(scrutins, "scrutins", 17, true)).toEqual([]);
        expect(skippedLegislatures(scrutins, "scrutins", null, false)).toEqual([]);
    });
});
