import fs from "fs";
import os from "os";
import path from "path";
import { ParserJobFactory } from "./ParserJobFactory";

jest.mock("../const", () => {
    const actual = jest.requireActual("../const");
    const nodeFs = jest.requireActual("fs");
    const nodePath = jest.requireActual("path");
    const base = nodePath.join(jest.requireActual("os").tmpdir(), "parser-factory-data");
    nodeFs.rmSync(base, { recursive: true, force: true });
    return {
        ...actual,
        baseInData: nodePath.join(base, "unzip"),
        baseOutData: nodePath.join(base, "parser"),
    };
});

const data = path.join(os.tmpdir(), "parser-factory-data");

// Le téléchargeur crée le dossier du domaine avant de télécharger : un
// téléchargement jamais réussi le laisse vide.
const emptyDomain = (legislature: number, domain: string) =>
    fs.mkdirSync(path.join(data, "unzip", String(legislature), domain), { recursive: true });

async function parse(legislature: number) {
    const { job, outputDir } = ParserJobFactory.create({ domain: "debats", legislature });
    await job.run({ outputDir, exportSeparateFiles: true, exportSingleFile: false });
    return outputDir;
}

describe("ParserJobFactory, téléchargement jamais réussi", () => {
    beforeAll(() => {
        jest.spyOn(console, "log").mockImplementation(() => {});
        jest.spyOn(console, "warn").mockImplementation(() => {});
        jest.spyOn(console, "error").mockImplementation(() => {});
        emptyDomain(15, "debats");
        emptyDomain(17, "debats");
    });

    afterAll(() => {
        jest.restoreAllMocks();
        fs.rmSync(data, { recursive: true, force: true });
    });

    it("laisse passer une législature close, avec des tables vides à importer", async () => {
        const outputDir = await parse(15);

        expect(fs.existsSync(path.join(outputDir, "debatsComptesRendus.json"))).toBe(true);
    });

    it("échoue pour la législature en cours : la synchro supprimerait ses lignes", async () => {
        await expect(parse(17)).rejects.toThrow("ENOENT");
    });

    it("échoue pour une législature close dont le dossier a un contenu inattendu", async () => {
        emptyDomain(16, "debats/autre");

        await expect(parse(16)).rejects.toThrow("ENOENT");
    });
});
