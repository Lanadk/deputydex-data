import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {ActeursExtractor} from "./ActeursExtractor";
import {OrganesExtractor} from "./OrganesExtractor";
import {chevauche} from "./periodeArchive";

const PERIODE = {debut: "2017-06-21", fin: "2022-06-21"};

function fichier(contenu: unknown): string {
    const chemin = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "periode-")), "f.json");
    fs.writeFileSync(chemin, JSON.stringify(contenu));
    return chemin;
}

const mandat = (uid: string, dateDebut: string, dateFin: string | null) =>
    ({uid, typeOrgane: "GP", dateDebut, dateFin, organes: {organeRef: `PO${uid}`}});

describe("période d'une archive historique", () => {
    it("garde ce qui chevauche la période, bornes absentes comprises", () => {
        expect(chevauche(PERIODE, "2012-06-20", "2017-06-20")).toBe(false);
        expect(chevauche(PERIODE, "2022-06-22", null)).toBe(false);
        expect(chevauche(PERIODE, "2012-01-01", null)).toBe(true);
        expect(chevauche(PERIODE, "2022-05-17", "2024-01-09")).toBe(true);
    });

    it("écarte les mandats hors période et les personnes qui n'en ont plus", async () => {
        const extracteur = new ActeursExtractor(15, PERIODE);
        await extracteur.processFile(fichier({acteur: {uid: "PA1", mandats: {mandat: [
            mandat("1", "2012-06-20", "2017-06-20"), mandat("2", "2017-06-27", "2022-06-21"),
        ]}}}));
        await extracteur.processFile(fichier({acteur: {uid: "PA2", mandats: {mandat: mandat("3", "1997-06-12", "2002-06-18")}}}));
        const tables = extracteur.getTables();

        expect(tables.acteurs!.map((a) => a.uid)).toEqual(["PA1"]);
        expect(tables.mandats!.map((m) => m.uid)).toEqual(["2"]);
        expect(tables.groupesVuDesMandats!.map((g) => g.id)).toEqual(["PO2"]);
    });

    it("écarte les organes dissous avant la période", async () => {
        const extracteur = new OrganesExtractor(15, PERIODE);
        await extracteur.processFile(fichier({organe: {uid: "PO1", codeType: "GP", viMoDe: {dateDebut: "2012-06-20", dateFin: "2017-06-20"}}}));
        await extracteur.processFile(fichier({organe: {uid: "PO2", codeType: "GP", viMoDe: {dateDebut: "2017-06-27"}}}));

        expect(extracteur.getTables().organes!.map((o) => o.uid)).toEqual(["PO2"]);
    });
});