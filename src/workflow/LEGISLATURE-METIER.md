# Mise en prod : la législature métier remplace `legislature_snapshot` (issue #134)

31 vues matérialisées et `ref_groupes.sql` n'utilisent plus `legislature_snapshot`. Les colonnes et les
types des vues ne changent pas : aucun déploiement du front n'est nécessaire.

## Ce qui change dans les données

Mesuré sur une base locale, en construisant les vues avant et après sur les mêmes données.

| Vue | Écart |
|---|---|
| `agg_deputes_dossiers_contributions` | 16e : 139 835 → 136 281 lignes ; 17e : 180 408 → 176 334. Les contributions reviennent à leur législature (un dossier de la 15e n'est plus listé en 16e et 17e) ; les textes du Sénat sont écartés |
| `mv_deputes_score_valeurs` | thème `rapports` : 40 valeurs, toutes en baisse |
| `agg_deputes_score` | 244 notes changent (1,5 point en moyenne, 17 au plus) ; rangs et vues de score des groupes suivent |
| `agg_deputes_badges` | 2 badges `rapporteur` passent de la 17e à la 16e (loi promulguée en juillet 2023) |

Toutes les autres vues sont identiques.

## Déroulé

Rien à lancer à la main : le merge sur `master` enchaîne `deploy-etl` puis `deploy-etl-sql` (deputydex-infrastructure),
qui rejoue référentiels et enrichment puis `syncViews.ts --yes`. Celui-ci recrée les vues dont le `.sql`
a changé, et celles qui les lisent, puis vide le cache du front.

1. **Choisir le moment.** Ne pas merger entre 4h55 et la fin de l'update de 5h.
2. **Durée.** Environ 13 minutes en local : la cascade recrée 106 fois des vues (certaines plusieurs
   fois). Chaque domaine est recréé dans une transaction, pendant laquelle les lectures du front sur
   ses vues **attendent** : surtout `amendements` (4 min 30), `scrutins` (2 min 30, 26 vues) et
   `groups` (2 min). Prévoir une heure creuse.
3. **Merger la PR**, puis suivre le workflow « Deploy ETL (prod) » dans deputydex-infrastructure. La sortie de
   `syncViews` liste les vues recréées.
4. **Préchauffer le cache** (facultatif, sinon le cron s'en charge le lendemain) : menu, option `w`.

## Vérifier

Sur le serveur, dans `deputydex-data` :

```bash
node_modules/.bin/ts-node src/workflow/aggregat/job/checkViews.ts   # toutes les vues à jour
```

En SQL :

```sql
-- 0 attendu (2 avant correction)
SELECT COUNT(*) FROM agg_deputes_badges
WHERE badge = 'rapporteur' AND legislature = 17 AND earned_on < '2024-07-01';

-- Baisse d'environ 2,5 % en 16e et en 17e
SELECT legislature, COUNT(*) FROM agg_deputes_dossiers_contributions
WHERE legislature IN (16, 17) GROUP BY 1 ORDER BY 1;
```

## Si le déploiement échoue

Une transaction en échec laisse les anciennes vues du domaine en place ; les domaines déjà passés gardent
les nouvelles. Corriger, puis relancer le workflow « Deploy ETL (prod) », ou à la main sur le serveur :

```bash
node_modules/.bin/ts-node src/workflow/aggregat/job/syncViews.ts         # dry-run
node_modules/.bin/ts-node src/workflow/aggregat/job/syncViews.ts --yes
```

## Revenir en arrière

Annuler (revert) la PR et merger : le même pipeline recrée les vues d'avant.

## Non couvert

- `ref_groupes` n'ajoute que des groupes inconnus : les lignes déjà en base ne changent pas.
- `acteurs_groupes.sql` recopie toujours la colonne (exclu de la règle ESLint).
- Le front filtre encore sur `legislature_snapshot` dans des repositories.
