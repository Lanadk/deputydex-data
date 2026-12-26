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
    "deputes/aggregations/agg_deputes_stats_votes.sql": ["votes-par-position", "fidelite", "position-du-groupe", "regroupement"],
    "groups/aggregations/agg_groupes_stats_proximite_votes_legislature.sql": ["positions-des-groupes", "paires", "taux-de-proximite"],
    "groups/aggregations/agg_groupes_stats_cohesion_mensuelle.sql": ["scrutins-retenus", "part-alignee", "moyenne-mensuelle"],
    "remuneration/aggregations/mv_deputes_scrutins_solennels_sessions.sql": ["scrutins-solennels", "votes-par-depute", "retenue"],
    "calendar/aggregations/agg_activity_calendar_mv.sql": ["votes-du-depute", "amendements-deposes", "amendements-cosignes"],
    "score/aggregations/mv_deputes_score_valeurs.sql": ["attendus-et-exprimes", "valeurs-par-theme"],
    "score/aggregations/agg_deputes_score_themes.sql": ["classement-du-theme"],
    "score/aggregations/agg_deputes_score.sql": ["moyenne-ponderee", "rang-sur-cent"],
    "remuneration/aggregations/mv_deputes_remuneration_jour.sql": ["jours-de-mandat", "indemnites-de-fonction", "montants-du-jour"],
    "remuneration/aggregations/agg_deputes_remuneration_mensuelle.sql": ["somme-du-mois"],
    "debats/aggregations/agg_debats.sql": ["seance-de-la-legislature", "paragraphes-retenus"],
    "debats/aggregations/agg_deputes_debats.sql": ["paragraphes-du-depute"],
    "debats/aggregations/agg_debats_orateurs.sql": ["mots", "qualite-de-gouvernement", "prises-de-parole", "groupe-a-la-date", "camp"],
    "debats/aggregations/agg_debats_camps.sql": ["totaux-par-camp"],
    "questions/aggregations/agg_deputes_questions.sql": ["questions-du-depute"],
    "questions/aggregations/agg_assemblee_questions.sql": ["questions-par-type"],
    "questions/aggregations/agg_assemblee_questions_themes.sql": ["questions-avec-rubrique", "compte-par-theme"],
    "questions/aggregations/agg_groupes_questions.sql": ["groupe-de-la-source", "totaux-par-groupe"],
    "questions/aggregations/agg_assemblee_questions_reponses.sql": ["date-de-reference", "etat-des-questions", "delais-de-reponse"],
    "questions/aggregations/agg_assemblee_questions_ministeres.sql": ["taux-par-ministere", "meme-ministere"],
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
