# Ajout de la 15e législature : mode opératoire et reprise

Document de travail, destiné à la personne ou à l'assistant IA qui reprend le chantier.
À supprimer (ou réduire) quand la 15e sera en production.

## ⚠️ Ne pas fusionner en l'état

La branche `feat/legislature-15` ne déclare que **2 des 9 sources** de la 15e (acteurs, scrutins).
Or le parsing et l'import bouclent sur **toutes** les législatures présentes dans `data/`, pour
**tous** les domaines. Dès que `data/download/unzip/15/` existe :

- `parse<Domaine>` échoue (`ENOENT … unzip/15/amendements`) ;
- `import<Domaine>` échoue (`ENOENT … tables/15/amendements.json`) ;
- le parsing global (`trtCheckCollecte`, donc les workflows `init` et `update`) passe par les
  mêmes répertoires : la mise à jour des législatures 16 et 17 serait bloquée aussi.

Avant de fusionner : soit les 9 sources sont ajoutées et testées, soit le pipeline accepte qu'une
législature n'ait pas un domaine.

## État au 2026-12-26

| Domaine | Source au seed | Téléchargé | Parsé | Importé | Contrôlé |
|---|---|---|---|---|---|
| acteurs (dont organes, mandats) | oui | oui | oui | oui | oui |
| scrutins | oui | oui | oui | oui | oui |
| amendements | non | non | non | non | non |
| dossiers_legislatifs (et documents) | oui | oui | oui | oui | oui |
| reunions | oui | oui | oui | oui | oui |
| questions (3 jeux) | oui | oui | oui | oui | oui |
| debats | oui | oui | oui | oui | oui |

Référentiels, enrichissement et agrégats : **lancés** sur la base d'essai (sans amendements).
Front : **pas encore testé**.

## Résultats de l'essai acteurs + scrutins

Base neuve contenant les 15e, 16e et 17e :

- 4417 scrutins importés pour 4417 fichiers, du 2017-07-04 au 2022-02-24 ; 472 631 votes ;
  aucun vote sans acteur.
- Acteurs, scrutins et mandats : aucune erreur, aucune adaptation de code nécessaire.
- 16e et 17e inchangées par l'ajout de la 15e (mêmes nombres de mandats et de votes que dans une
  base sans la 15e).
- **30 scrutins** de la 15e (5 en 16e, 0 en 17e) ont des totaux officiels différents du décompte
  des votes. Vérifié sur `VTANR5L15V2744` : le fichier source annonce 573 « pour » et n'en liste
  que 527 nominativement. L'écart vient de la source, pas du parseur (un seul scrutin vérifié).
- **`acteurs.legislature_snapshot`** : la projection garde la législature du premier import
  (`project_acteurs.sql` ne met pas la colonne à jour). 196 acteurs ayant un mandat de député en
  17e sont marqués 15. Effet connu : la synchro ne supprime que les acteurs marqués de la
  législature courante, ces 196 ne seraient donc jamais supprimés. Comportement déjà présent
  entre 16 et 17, mais amplifié. Le front filtre des `legislature_snapshot` sur les
  amendements, pas sur les acteurs.
- Les acteurs de l'archive 15e apportent aussi 154 mandats de députés de la 14e
  (`mandats.legislature = 14`) : vérifier que rien ne propose la 14e à l'affichage.
- Groupes de la 15e référencés par les votes (à prévoir côté front : couleurs, filiation) :
  `LAREM, LR, DEM, MODEM, NI, UDI-AGIR, SOC, LC, NG, UDI-A-I, UDI-I, UDI_I, LT, AGIR-E, GDR, FI, EDS`.

## Dossiers et documents

- 4980 dossiers et 10 506 documents parsés pour autant de fichiers sources.
- Seuls 9 documents de la 15e renseignent `organesReferents` : limite de la source, pas du parseur.
- Un dossier repris d'une législature à l'autre figure dans plusieurs archives. La projection gardait
  la première importée (la 15e aurait écrasé les 16e et 17e) ; elle garde désormais la plus récente.
  Cela change aussi l'arbitrage entre 16 et 17 (la 17e gagne).

## Questions

- 52 232 questions pour autant de fichiers (45 665 écrites, 4851 au Gouvernement, 1716 orales).
- Les dates de la 15e sont en `JJ/MM/AAAA` : `toDateOrNull` les convertit.
- Aucune question de la 15e n'a de `ministere_uid` ni de `date_jo` d'attribution : la source ne donne
  que le libellé abrégé. L'agrégat par ministère regroupe par libellé, il n'est pas touché.

## Réunions

- 55 132 réunions pour 55 283 fichiers : 151 sans organe ni demandeur sont écartées.
- La 15e écrit `demandeurs` (parfois une liste) là où la 16e écrit `demandeur` : le parseur lit les deux
  et garde le premier.

## Débats

- 1560 comptes rendus. Les 2 comptes rendus du Congrès (`CRSJ…`) sont écartés : pas des séances de
  l'Assemblée, identifiants en collision, et aucun en 16e ni 17e.
- La signature de fin de compte rendu reprend l'identifiant de la dernière phrase : premier paragraphe gardé.
- Seuls 326 comptes rendus (à partir de fin 2020) portent une référence de séance.
- 23 orateurs (ministres non députés, environ 20 000 interventions) n'ont pas de fiche dans l'archive
  acteurs de la 15e : le libellé de l'orateur est présent, pas le lien vers l'acteur.

## Mandats, groupes, agrégats

- L'archive 15e laisse la plupart de ses mandats ouverts : ils sont clos au 2022-06-21 à la synchro des
  mandats. La 17e en cours n'est pas touchée.
- Les 17 groupes de la 15e sont au référentiel, sans année de fondation ni site pour les codes nouveaux
  (LAREM, MODEM, FI, NG, LC, UDI-*, LT, EDS, AGIR-E) : à compléter avec des sources.
- Sur base neuve, la création des vues échouait (scrutins créés après le calendrier) : ordre corrigé.
- À vérifier avant publication : présence en séance de la 15e à 35,8 %, contre environ 50 % ensuite.

## Amendements : téléchargement impossible au 2026-12-26

Le serveur de l'AN coupe le transfert (618 Mo ; la 16e, 363 Mo, est tronquée aussi). Le téléchargeur
du pipeline repart de zéro à chaque échec : il faudrait lui ajouter la reprise (Range).
La source est déclarée au seed local mais **non commitée**.

## Sources restantes

Préfixe : `https://data.assemblee-nationale.fr/static/openData/repository/15/`
(présence vérifiée le 2026-12-26).

| Domaine (`ref_data_domains.code`) | Chemin | Zip |
|---|---|---|
| amendements | `loi/amendements_legis/Amendements_XV.json.zip` | 619 Mo |
| dossiers_legislatifs | `loi/dossiers_legislatifs/Dossiers_Legislatifs_XV.json.zip` | 15 Mo |
| reunions | `vp/reunions/Agenda_XV.json.zip` | 37 Mo |
| questions_gouvernement | `questions/questions_gouvernement/Questions_gouvernement_XV.json.zip` | 14 Mo |
| questions_orales_sans_debat | `questions/questions_orales_sans_debat/Questions_orales_sans_debat_XV.json.zip` | 6 Mo |
| questions_ecrites | `questions/questions_ecrites/Questions_ecrites_XV.json.zip` | 105 Mo |
| debats | `vp/syceronbrut/syseron.xml.zip` | 142 Mo |

Attention : les chemins diffèrent de ceux de la 16e (suffixe `_XV`, `amendements_legis` au lieu de
`amendements_div_legis`). Le format des amendements est donc le plus susceptible de différer.
Vérifier l'espace disque avant de les charger.

## Mode opératoire (essai isolé)

Ne pas tester dans la copie de travail habituelle : `data/` est partagé, et la synchro supprime les
lignes de la législature courante absentes de l'import.

1. **Worktree** dans un dossier qui a son propre `data/` (le pipeline écrit dans le `data/` voisin
   du dépôt) :
   `git worktree add <ailleurs>/essai-l15/deputydex-data feat/legislature-15`, puis `npm ci` et
   `npm run prisma:generate`.
2. **Base neuve** : créer `deputydex_l15`, donner la base et le schéma `public` au rôle ETL, puis
   copier `.env.local` en changeant `DB_NAME` et le nom de base dans `DB_URL`.
3. `npx dotenv -e .env.local -- npx prisma migrate deploy`, puis `npm run prisma:seed`.
4. **Télécharger la 15e seule** avec `DownloadFilesUsecase.execute({legislature: <id>})`.
   Le filtre attend `param_legislatures.id`, **pas le numéro** (sur une base neuve, la 15e a
   l'id 1 ; sur une base existante, ce sera un autre id).
5. **Parser** : `npx ts-node src/workflow/parser/job/unit-parser/parse<Domaine>.ts`
   (`parseActeurs` traite aussi les organes).
6. **Ajouter les tables 16 et 17** : copier depuis le `data/parser/tables/{16,17}` habituel les
   mêmes fichiers que ceux produits dans `tables/15`. Obligatoire, sinon la synchro supprime les
   lignes de la législature courante.
7. **Importer** : `npx ts-node src/workflow/import/job/unit-import/import<Domaine>.ts --auto-cleanup`
   (acteurs, puis scrutins, puis mandats).
8. **Contrôler** : nombre de scrutins contre nombre de fichiers ; totaux officiels
   (`scrutins_agregats`) contre décompte de `votes_deputes` ; 16e et 17e inchangées.
   `scrutins.legislature` est du texte (`'15'`), `mandats.legislature` un entier.

## Suite à faire, dans l'ordre

1. Dossiers et documents, puis les trois jeux de questions, les réunions et les débats : ajouter la
   source au seed, télécharger, parser, importer, contrôler, un domaine par commit.
2. Les amendements en dernier (volume et format).
3. Référentiels (photos, groupes), enrichissement, agrégats. Vérifier les vues qui supposent des
   dates de législature ou seulement 16 et 17 (badges, classements).
4. Lancer le front sur la base d'essai : sélecteur de législature (la 15e apparaît dès qu'elle est
   dans `param_legislatures`), couleurs et filiation des groupes, hémicycle, pages sans données.
5. Régler le point « Ne pas fusionner en l'état ».
6. Production : relancer le seed (idempotent, vérifié sur la base d'essai), puis un `init` ou
   `update` complet.

## Acteurs : archive historique AMO30

Le jeu `AMO20` de la 15e n'a ni les Premiers ministres ni le Bureau de l'Assemblée. La source est
l'archive historique `AMO30` (dépôt 17 de l'AN), qui contient tous les mandats depuis la 11e
législature. À la lecture, seul ce qui chevauche la période de la 15e est gardé
(`periodesArchivesHistoriques`, dans `parser/job/const.ts`).

Importer les acteurs **et** les mandats (`importActeurs.ts` puis `importMandats.ts`), puis relancer
référentiels, enrichissement et agrégats.

## Photos

`workflow/photos/trtPhotosDeputes.ts --legislature=15 --front=<dépôt du front>` (usage en tête du
fichier). Les députés sans image officielle (erreur 404) restent sans photo.
