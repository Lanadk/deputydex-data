-- Annule 20261218120000_add_ref_presidentielles : les référentiels des
-- présidentielles ne sont pas prêts. Ces tables ne contiennent que des données
-- rechargées par des scripts, et rien d'autre ne les lit.
-- Les tables qui en référencent une autre partent en premier.
DROP TABLE "ref_pres_proposition_liens";
DROP TABLE "ref_pres_propositions";
DROP TABLE "ref_pres_programmes";
DROP TABLE "ref_pres_candidats";
DROP TABLE "ref_pres_themes";
DROP TABLE "ref_pres_elections";
