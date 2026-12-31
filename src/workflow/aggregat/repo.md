# Aggregat — vues matérialisées de statistiques

Dernière étape du pipeline : calcule les statistiques et vues agrégées consommées par le frontend
(effectifs et cohésion des groupes, participation aux scrutins, calendrier d'activité, fiches députés…) sous
forme de **vues matérialisées PostgreSQL** (`agg_*` / `mv_*`).

## Deux modes, par domaine

Chaque domaine (`acteurs`, `groups`, `calendar`, `deputes`) a **deux jobs** :

| Job | Rôle | Idempotent ? | Quand l'utiliser |
|---|---|---|---|
| `aggregation-oneshot.ts` | `CREATE MATERIALIZED VIEW IF NOT EXISTS` pour chaque vue du domaine, depuis `src/sql/scripts/<domaine>/aggregations/<vue>.sql` | ✅ Oui — les vues (et leurs index) déjà existantes sont ignorées, sans erreur | Initialisation d'une base (`workflow_init` / menu → option 7), **et rejouable à chaque déploiement** pour créer automatiquement les vues nouvellement ajoutées (voir « Créer une vue manquante en prod » ci-dessous) |
| `aggregation.ts` | `REFRESH MATERIALIZED VIEW` pour chaque vue du domaine | ✅ Oui | À chaque mise à jour des données (`workflow_update` / menu → option 6) |

Les deux s'appuient sur `PipelineJob` (`workflow/_common/job/PipelineJob.ts`) avec les steps `createView` /
`refreshView` respectivement, exécutés séquentiellement dans l'ordre de la liste `VIEWS` du job.

`trtAggregatCollecte.ts` (refresh) et `trtAggregatCollecte-oneshot.ts` orchestrent les 11 domaines dans
l'ordre : `acteurs → groupes → calendar → deputes → reunions → debats → scrutins → presence → remuneration → score → questions → amendements → badges`
(les briques `reunions`, `debats`, `scrutins` avant `presence`, qui les lit ; `score` et `badges` après `presence`).

Les domaines `reunions`, `debats`, `scrutins`, `presence`, `remuneration`, `score` et `questions` utilisent le job générique
`job/domainAggregation.ts` : leur `aggregation-oneshot.ts` déclare seulement la liste `VIEWS` (exportée, dans
l'ordre de création) et leur `aggregation.ts` la réutilise. Préférer ce modèle pour un nouveau domaine.

## Domaines et vues

| Domaine | Fichier SQL | Vues (`src/sql/scripts/<domaine>/aggregations/`) |
|---|---|---|
| **acteurs** | `agg_acteurs_stats_*.sql`, `agg_assemblee_parite_mensuelle.sql` | `agg_acteurs_stats_professions`, `agg_acteurs_stats_genre`, `agg_acteurs_stats_age`, `agg_acteurs_stats_geographie_election`, `agg_acteurs_stats_geographie_naissance`, `agg_assemblee_parite_mensuelle` (part des femmes au fil d'une législature et sa moyenne) |
| **groups** | `agg_groupes_*.sql`, `mv_groupes_*.sql`, `agg_assemblee_*.sql`, `mv_assemblee_*.sql` | 28 vues : effectifs (courant/législature), cohésion (mensuelle/législature), couverture des scrutins, participation, expression des votes, positions politiques, bilan des votes (`agg_groupes_stats_votes_bilan` : nombres de pour / contre / abstention / non-votant / absent et scrutins participés ; absents = membres du groupe à la date du scrutin sans ligne de vote), démographie, stabilité, proximité de votes, professions (+ catégories/familles), présidents de groupe (`mv_groupes_presidents`), fiche infos, âge, parité, cumul de mandats, géographie (élection / naissance dép. / naissance pays), tranche d'âge, participation de l'Assemblée, présidents de l'Assemblée (`mv_assemblee_presidents`) |
| **calendar** | `agg_activity_calendar_mv.sql`, `agg_activity_calendar_details_mv.sql` | `agg_activity_calendar_mv`, `agg_activity_calendar_details_mv` |
| **deputes** | `agg_deputes_cards.sql`, `agg_deputes_stats_votes.sql`, `agg_deputes_stats_age.sql`, `agg_deputes_dossiers_contributions.sql`, `agg_deputes_tendances_recentes.sql` | `agg_deputes_cards`, `agg_deputes_stats_votes` (positions, fidélité au groupe, participation = votes exprimés ÷ scrutins tenus pendant le mandat hors non-votes statutaires), `agg_deputes_stats_age`, `agg_deputes_dossiers_contributions` (contributions d'un député par dossier législatif : amendements déposés / adoptés / co-signés, auteur ou co-signataire du texte, rapporteur par étape), `agg_deputes_tendances_recentes` (activité de chaque député sur les 30 jours qui finissent au dernier scrutin de la législature : votes exprimés, votes rebelles, amendements déposés — « ce mois-ci » de l'accueil du front) |
| **reunions** | `mv_reunions_presence_jour.sql` | `mv_reunions_presence_jour` (présences en commission par député et par jour) |
| **debats** | `mv_debats_*.sql`, `agg_debats.sql`, `agg_deputes_debats.sql` | `mv_debats_presence_jour` (prises de parole, interruptions, présidence par député et par jour), `mv_debats_seances_jours` (séances publiques réellement tenues, d'après les comptes rendus), `agg_debats` et `agg_deputes_debats` (débats en séance et débats d'un député, avec leurs paragraphes) |
| **scrutins** | `mv_scrutins_*.sql` | `mv_scrutins_presence_jour` (votes personnels / par délégation par député et par jour), `mv_scrutins_jours` (scrutins publics par jour), `mv_scrutins_groupes_positions` (position de chaque groupe par scrutin, recalculée ; rafraîchie avant `calendar`, `deputes` et `badges`, qui la lisent) |
| **remuneration** | `mv_deputes_*.sql`, `agg_*_remuneration*.sql` | Rémunération brute **estimée** des députés, d'après le barème `ref_indemnites_parlementaires` (job referentials) : `mv_deputes_scrutins_solennels_sessions` (participation aux scrutins publics solennels `SPS` par session du 1er octobre au 30 septembre, motions de censure exclues ; palier de retenue de l'art. 159 : 1/3 de l'indemnité de fonction sous 2/3 de participation, 2/3 sous la moitié), `mv_deputes_remuneration_jour` (député × jour de mandat : base, résidence, fonction, indemnités spéciales des fonctions — Bureau, présidences de commission, rapporteurs généraux, OPECST —, retenue, groupe du jour), `agg_deputes_remuneration_mensuelle`, `agg_deputes_remuneration_sessions`, `agg_deputes_remuneration` (cumul, moyenne mensuelle, montant mensuel au dernier jour, fonctions), `agg_groupes_remuneration` (chaque jour compte pour le groupe du député ce jour-là, moyennes pondérées par mois-députés), `agg_assemblee_remuneration` (moyenne, médiane, min, max), `agg_assemblee_remuneration_sessions` (députés à retenue d'un tiers / deux tiers et montant retenu, par session), `agg_assemblee_remuneration_seuil` (répartition des députés × sessions autour du seuil des 2/3, en votes d'écart de -6 à +6 ; sessions terminées d'au moins 10 votes). **Simulation** (règle non en vigueur) : `mv_deputes_scrutins_sessions` (même palier de l'art. 159 appliqué à tous les scrutins publics `SPO` et `SPS`, motions de censure et Congrès exclus), `agg_deputes_remuneration_simulation` (député × session : retenue réelle et retenue simulée, en palier et en euros), `agg_assemblee_remuneration_simulation` (cas sous le seuil réel / simulé, sur le périmètre de `agg_assemblee_remuneration_seuil` ; députés concernés et montants sur la législature). Hors estimation : retenues en commission (art. 42), excuses légales absentes de l'open data, frais de mandat |
| **presence** | `mv_deputes_presence_jour.sql`, `agg_*_presence*.sql` | `mv_deputes_presence_jour` (consolidation député × jour), `agg_deputes_presence`, `agg_deputes_presence_mensuelle`, `agg_deputes_presence_annuelle`, `agg_groupes_presence`, `agg_groupes_presence_mensuelle`, `agg_groupes_presence_annuelle`, `agg_assemblee_presence`, `agg_assemblee_presence_mensuelle`, `agg_assemblee_presence_annuelle`, `agg_assemblee_presence_jour`, `agg_assemblee_presence_jour_semaine`, `agg_methodologie_mesures` (chiffres cités par les pages Méthodologie du site) (taux et volume de présence ; jour par jour et par jour de la semaine pour l'Assemblée ; annuelles : années civile, parlementaire et — député et Assemblée, pas groupe — de mandat ; lignes `legislature IS NULL` = toutes législatures confondues pour le député et l'Assemblée) — démarche et règles : `src/sql/scripts/presence/README.md` |
| **score** | `mv_deputes_score_valeurs.sql`, `agg_*_score*.sql` | Score d'activité de 0 à 100, d'après les thèmes, poids et seuils de `ref_score_themes` (job referentials) : `mv_deputes_score_valeurs` (député × thème : valeur brute — participation aux scrutins solennels `SPS` et ordinaires `SPO`, présence en commission, interventions, questions, amendements déposés / adoptés par mois de mandat, rapports par an — et base comparée au seuil ; groupe principal), `agg_deputes_score_themes` (score = part des députés classés de la législature qu'il fait strictement mieux que, rang, effectif ; poids en %), `agg_deputes_score` (rang centile de la moyenne pondérée des thèmes classés, poids des thèmes non classés redistribué ; classé si ses thèmes classés pèsent au moins 50 %), `agg_groupes_score_themes`, `agg_groupes_score` (médianes des membres, groupe principal ; rang parmi les groupes, hors non-inscrits) |
| **amendements** | `mv_amendements_*.sql`, `agg_*_amendements*.sql` | `mv_amendements_issues` (un amendement et son issue) et `mv_amendements_volumes` (les volumes par issue, par regroupement), lues par les autres ; `mv_amendements_liste` (une ligne par amendement, pour la liste du site). Amendements et leur issue (adopté, rejeté, tombé, non soutenu, retiré, irrecevable, en cours) : total de l'Assemblée (`agg_assemblee_amendements`), par groupe et par député (déposés en son nom et comme rapporteur, à part), par dossier, et co-signatures entre groupes (`agg_groupes_amendements_cosignatures`) |
| **dossiers** | `mv_dossiers_*.sql` | Ce qui s'est fait sur chaque dossier législatif : `mv_dossiers_scrutins` (ses scrutins, reliés par l'étape, l'amendement ou le titre) et `mv_dossiers_debats` (ses débats en séance, reliés par les amendements discutés ou le titre). Lit `agg_debats` et `mv_amendements_liste` |
| **questions** | `agg_*_questions*.sql` | Questions posées par député et par législature : `agg_deputes_questions` (total, au Gouvernement, orales sans débat, écrites), `agg_deputes_questions_themes` (nombre et rang de chaque rubrique) ; les mêmes pour l'Assemblée entière : `agg_assemblee_questions` (avec le nombre d'auteurs), `agg_assemblee_questions_themes` ; pour les questions écrites, `agg_assemblee_questions_reponses` (répondues, en attente, délais) et `agg_assemblee_questions_ministeres` (volume, taux et délai de réponse par intitulé) |
| **badges** | `agg_deputes_badges.sql`, `agg_groupes_badges.sql` | Badges obtenus par chaque député et chaque groupe (suivi par son code), avec leur date d'obtention, sur toutes les législatures couvertes (seuils : `ref_deputes_badges`, `ref_groupes_badges`, job referentials). Recalculés depuis tout l'historique à chaque rafraîchissement : ajouter une législature aux données met les badges à jour |

## Utilisation

```bash
# Tous domaines
npx ts-node src/workflow/aggregat/job/trtAggregatCollecte.ts            # refresh
npx ts-node src/workflow/aggregat/job/trtAggregatCollecte-oneshot.ts    # create (⚠️ une seule fois)

# Un domaine
npx ts-node src/workflow/aggregat/job/groups/aggregation.ts             # refresh
npx ts-node src/workflow/aggregat/job/groups/aggregation-oneshot.ts     # create (⚠️ une seule fois)
# idem pour acteurs/ calendar/ deputes/
```

Le menu interactif (`src/menu.sh`) expose ces deux modes pour chaque domaine sous *Aggregation Jobs*, et
demande une confirmation explicite avant tout job « One shot ».

## ⚠️ Attention

- Idempotence = protège uniquement le cas **« nouvelle vue »**. Si la définition SQL d'une vue **déjà créée**
  est modifiée, `IF NOT EXISTS` l'ignore : la base garde l'ancienne définition. `checkViews.ts` le détecte
  (voir « Vérifier que les vues sont à jour » ci-dessous) et fait échouer le cron `updateAll.ts` ; pour
  propager le changement, utiliser `syncViews.ts` ou `recreateView.ts` (voir plus bas)
  plutôt qu'un `DROP` à la main.
- Toujours ajouter une nouvelle vue aux **deux** jobs du domaine concerné (`VIEWS` dans `aggregation.ts` et
  `aggregation-oneshot.ts`, cette dernière exportée pour alimenter `registry.ts`) ainsi qu'au fichier `.sql`
  correspondant dans `aggregations/`, pour que création, refresh et recréation restent synchronisés.

## Vérifier que les vues sont à jour

À la création d'une vue (one-shot ou `recreateView.ts`), le SHA-256 de son `.sql` est enregistré en commentaire
de la vue : `COMMENT ON MATERIALIZED VIEW agg_x IS 'sql-sha256:<hash>'` (`_common/infrastructure/db/viewFingerprint.ts`).
Une vue déjà existante, ignorée par `IF NOT EXISTS`, garde l'empreinte de sa définition réelle.

`checkViews.ts` compare, pour chaque vue du registre, cette empreinte au `.sql` du repo (lecture seule) :

| État | Signification | Correction |
|---|---|---|
| à jour | la vue a été créée depuis le `.sql` actuel | — |
| en retard | le `.sql` a changé depuis la création de la vue | `recreateView.ts --stale --yes` (ou `<vue> --yes`) |
| empreinte inconnue | vue créée avant ce mécanisme, ou à la main | `recreateView.ts --stale --yes`, une fois |
| absente | vue jamais créée | `trtAggregatCollecte-oneshot.ts` |

Si une vue n'est pas à jour, le job sort en code 1 et affiche les commandes à lancer. Il tourne en dernière
étape du cron `updateAll.ts` (après l'import et le vidage du cache du front, qu'il ne retarde pas) : le run
du cron échoue tant qu'une vue est en retard. Aussi disponible via `menu.sh` → *Aggregation Jobs* → *Check
Views*.

```bash
npx ts-node src/workflow/aggregat/job/checkViews.ts
```

`recreateView.ts --stale` recrée toutes les vues en retard ou d'empreinte inconnue : il relit l'état du check,
puis traite les domaines dans l'ordre du registre, **une transaction par domaine** (les lectures du front ne
sont bloquées que sur les vues du domaine en cours). Avant chaque domaine, il relit l'état et saute les vues
déjà recréées par le `CASCADE` d'un domaine précédent. Sans `--yes`, il liste seulement les vues par domaine.
Les vues créées avant ce mécanisme sont toutes « empreinte inconnue » : un `--stale --yes` les initialise.

## Aligner la base sur le repo : `syncViews.ts`

`syncViews.ts` traite tous les cas du tableau en une commande, sans toucher aux vues à jour :

1. supprime les vues retirées du registre (`DROP` **sans** `CASCADE`, en une transaction : si une vue en
   dépend encore, rien n'est supprimé et le job échoue) ;
2. crée les vues absentes et recrée les vues en retard ou d'empreinte inconnue, domaine par domaine dans
   l'ordre du registre (même mécanique que `recreateView.ts --stale`, une transaction par domaine) ;
3. vide le cache du front.

Sans changement, il ne fait rien : le déploiement de l'ETL le lance à chaque push (deputydex-infrastructure, rôle
`deploy-etl-sql`), après les référentiels et l'enrichissement. Une vue créée ou recréée part des données du
moment ; les autres sont rafraîchies par le cron quotidien. Sans `--yes`, il liste seulement ce qu'il ferait.

```bash
npx ts-node src/workflow/aggregat/job/syncViews.ts          # dry-run
npx ts-node src/workflow/aggregat/job/syncViews.ts --yes
```

Pour supprimer une vue : retirer son `.sql` et son nom des `VIEWS` des deux jobs du domaine, l'ajouter à
`prisma/drop-views.ts` ; le déploiement suivant la supprime de la base.

## Modifier la définition d'une vue déjà créée

`recreateView.ts` fait le `DROP MATERIALIZED VIEW IF EXISTS ... CASCADE` puis rejoue le `.sql` du domaine
(résolu via `registry.ts`, construit à partir des `VIEWS` exportées des `aggregation-oneshot.ts`) — pour une
ou plusieurs vues nommées explicitement. C'est le seul chemin qui propage un changement de définition SQL sur
une vue déjà en prod ; ni le one-shot (`IF NOT EXISTS`) ni le refresh (`REFRESH MATERIALIZED VIEW`) ne le font.

Tout se fait dans une transaction : DROP, recréation des vues nommées **et** des vues du registre emportées par
le `CASCADE` (une vue qui lit la vue recréée), dans l'ordre du registre, puis enregistrement de leur empreinte.
Si un `.sql` échoue, rien n'est modifié. Pendant la transaction, les lectures du front sur ces vues attendent
au lieu d'échouer. Le job vide ensuite le cache du front (`POST /api/revalidate`, comme `updateAll.ts`).

```bash
# Dry-run par défaut : liste ce qui serait droppé/recréé, ne fait rien sans --yes
npx ts-node src/workflow/aggregat/job/recreateView.ts agg_groupes_effectifs_current

# Confirmé : DROP CASCADE + recréation
npx ts-node src/workflow/aggregat/job/recreateView.ts agg_groupes_effectifs_current --yes

# Plusieurs vues en une commande
npx ts-node src/workflow/aggregat/job/recreateView.ts agg_deputes_cards agg_deputes_stats_age --yes
```

⚠️ `CASCADE` peut aussi emporter des objets **hors registre** (vue créée à la main...), qui ne sont pas
recréés. Vérifier `pg_depend`/tester en dev si un doute. Disponible aussi via `menu.sh` → *Aggregation Jobs* →
option *« Recreate View(s) »*, qui ajoute une confirmation `y/N` avant de passer `--yes`. Après recréation,
rien d'autre à faire : le prochain passage du refresh (cron `updateAll.ts`) reprend le rafraîchissement des
données normalement.

## Contrat avec le front

Le front lit les vues `agg_*` / `mv_*` en SQL brut (`prisma.$queryRaw`), hors de `schema.prisma` : renommer
une colonne ou changer son type ne casse ni la CI data ni le build front, seulement l'affichage.
`contract/front-views.contract.json` liste, pour chaque vue lue par le front, les colonnes qu'il lit et leur
type Postgres (sans longueur ni précision : `character varying`, `numeric`...).

`contract/frontContract.it.spec.ts` (CI, job `test-integration`) recrée toutes les vues depuis leur `.sql`
actuel, sur des copies vides des tables, dans un schéma jetable annulé à la fin : la base n'est pas modifiée.
Il échoue si une colonne du contrat manque ou a changé de type. Les colonnes en plus sont libres.

**Règle** : supprimer, renommer ou changer le type d'une colonne du contrat se fait en coordination avec le
front. On ajoute d'abord la nouvelle colonne, on adapte le front, puis on retire l'ancienne. Le contrat est mis
à jour dans la même PR que le `.sql`. Quand le front se met à lire une nouvelle vue ou une nouvelle colonne,
on l'ajoute au contrat.

## Créer une vue manquante en prod (déploiement en attendant l'automatisation complète)

Le déploiement (`prisma migrate deploy`, voir le rôle `deploy-etl` de `deputydex-infrastructure`) ne crée **aucune** vue
matérialisée — c'est le rôle de ces jobs d'aggregat. Depuis que `aggregation-oneshot.ts` est idempotent, on
peut le rejouer sans risque après un déploiement pour rattraper une vue nouvellement ajoutée :

```bash
npx ts-node src/workflow/aggregat/job/trtAggregatCollecte-oneshot.ts   # toutes les vues, tous domaines
# ou, ciblé sur un seul domaine :
npx ts-node src/workflow/aggregat/job/<domaine>/aggregation-oneshot.ts
```

contre la base de prod (`DB_URL` pointé dessus). Les vues déjà existantes sont ignorées ; seule la vue
manquante est créée. Côté `deputydex-infrastructure`, le rôle Ansible `deploy-etl-sql` (playbook dédié, chaîné juste après
`deploy-etl` — qui lui reste Prisma-only) exécute maintenant cette étape automatiquement à chaque déploiement,
avec les jobs referentials et enrichment — voir `ansible/roles/deploy-etl-sql/tasks/main.yml`.


