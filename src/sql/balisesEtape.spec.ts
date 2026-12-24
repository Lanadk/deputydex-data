import { readFileSync } from "fs";
import path from "path";

// Les balises `-- [etape:nom]` … `-- [/etape:nom]` désignent les passages que la
// page Méthodologie du front surligne. En retirer ou en renommer une fait
// disparaître le surlignage : ce test oblige à le faire en connaissance de cause.
const PASSAGES: Record<string, string[]> = {
    "presence/aggregations/mv_deputes_presence_jour.sql": ["seances-tenues", "jours-attendus", "jours-presents"],
    "scrutins/aggregations/mv_scrutins_presence_jour.sql": ["tri-des-votes", "votes-hors-censure", "votes-impossibles"],
    "scrutins/aggregations/mv_scrutins_jours.sql": ["scrutins-hors-censure"],
    "presence/aggregations/agg_deputes_presence.sql": ["taux", "par-source"],
    "presence/aggregations/agg_groupes_presence.sql": ["taux"],
    "presence/aggregations/agg_deputes_presence_mensuelle.sql": ["taux-par-mois", "votes-par-mois", "participation", "jours-de-presence"],
    "presence/aggregations/agg_deputes_presence_annuelle.sql": ["annees-de-mandat", "moyenne-par-mois-actif"],
};

describe("balises d'étape des fichiers SQL", () => {
    it.each(Object.entries(PASSAGES))("%s : chaque passage est ouvert puis fermé, une seule fois", (fichier, noms) => {
        const lignes = readFileSync(path.join(__dirname, "scripts", fichier), "utf-8").split(/\r?\n/).map((l) => l.trim());

        for (const nom of noms) {
            const ouvertures = lignes.flatMap((l, i) => (l === `-- [etape:${nom}]` ? [i] : []));
            const fermetures = lignes.flatMap((l, i) => (l === `-- [/etape:${nom}]` ? [i] : []));

            expect([nom, ouvertures.length, fermetures.length]).toEqual([nom, 1, 1]);
            expect(fermetures[0]).toBeGreaterThan(ouvertures[0]! + 1);
        }
    });
});
