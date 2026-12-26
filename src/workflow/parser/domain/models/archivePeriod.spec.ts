import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {ActeursExtractor} from "./ActeursExtractor";
import {OrganesExtractor} from "./OrganesExtractor";
import {overlaps} from "./archivePeriod";

const PERIOD = {start: "2017-06-21", end: "2022-06-21"};

function writeFixture(content: unknown): string {
    const filePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "archive-period-")), "f.json");
    fs.writeFileSync(filePath, JSON.stringify(content));
    return filePath;
}

const mandat = (uid: string, dateDebut: string, dateFin: string | null) =>
    ({uid, typeOrgane: "GP", dateDebut, dateFin, organes: {organeRef: `PO${uid}`}});

describe("période d'une archive historique", () => {
    it("garde ce qui chevauche la période, bornes absentes comprises", () => {
        expect(overlaps(PERIOD, "2012-06-20", "2017-06-20")).toBe(false);
        expect(overlaps(PERIOD, "2022-06-22", null)).toBe(false);
        expect(overlaps(PERIOD, "2012-01-01", null)).toBe(true);
        expect(overlaps(PERIOD, "2022-05-17", "2024-01-09")).toBe(true);
    });

    it("écarte les mandats hors période et les personnes qui n'en ont plus", async () => {
        const extractor = new ActeursExtractor(15, PERIOD);
        await extractor.processFile(writeFixture({acteur: {uid: "PA1", mandats: {mandat: [
            mandat("1", "2012-06-20", "2017-06-20"), mandat("2", "2017-06-27", "2022-06-21"),
        ]}}}));
        await extractor.processFile(writeFixture({acteur: {uid: "PA2", mandats: {mandat: mandat("3", "1997-06-12", "2002-06-18")}}}));
        const tables = extractor.getTables();

        expect(tables.acteurs!.map((a) => a.uid)).toEqual(["PA1"]);
        expect(tables.mandats!.map((m) => m.uid)).toEqual(["2"]);
        expect(tables.groupesVuDesMandats!.map((g) => g.id)).toEqual(["PO2"]);
    });

    it("écarte les organes dissous avant la période", async () => {
        const extractor = new OrganesExtractor(15, PERIOD);
        await extractor.processFile(writeFixture({organe: {uid: "PO1", codeType: "GP", viMoDe: {dateDebut: "2012-06-20", dateFin: "2017-06-20"}}}));
        await extractor.processFile(writeFixture({organe: {uid: "PO2", codeType: "GP", viMoDe: {dateDebut: "2017-06-27"}}}));

        expect(extractor.getTables().organes!.map((o) => o.uid)).toEqual(["PO2"]);
    });
});