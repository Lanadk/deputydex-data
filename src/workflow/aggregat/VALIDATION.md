# Validation des vues d'agrégation

Les vues `agg_*` / `mv_*` sont « la vérité » affichée par le front. Ce fichier
suit, vue par vue, si leur calcul est juste. Une vue est validée quand les
quatre niveaux ci-dessous ont été vérifiés.

| Niveau | Question | Comment on vérifie |
|---|---|---|
| 1. Définition | Mesure-t-on la bonne chose ? | Fiche ci-dessous : question, formule, choix ; sources (Règlement AN, Constitution, données AN, Datan…). Les choix sont tranchés par le mainteneur. |
| 2. Implémentation | Le SQL calcule-t-il la définition ? | Test d'intégration à fixtures (`*.it.spec.ts`), valeurs attendues calculées à la main. |
| 3. Données | Les sources sont-elles saines ? | Invariants sur la base réelle (taux dans [0, 100], ≤ 577 députés, sommes cohérentes, pas de doublons). |
| 4. Recoupement | Retrouve-t-on des chiffres publics ? | 3 à 5 cas réels comparés à une source externe (site AN, Datan, montants officiels). |

Une vue validée porte en 1re ligne de son `.sql` :
`OK VALIDE (AAAA-MM-JJ, <méthode>)`.

## Suivi

Légende du statut :

- ✅ validée avec la méthode notée ;
- ☑️ marquée `OK VALIDE`, sans date ni méthode : à compléter ;
- 🔎 en cours ;
- — à faire.

Dans les colonnes « front » et « test it », ✔ veut dire oui et un tiret veut dire non. La colonne « front » indique si la vue est lue par le front, d'après `contract/front-views.contract.json`. La colonne « test it » indique si la vue est citée dans un `*.it.spec.ts`.

Ordre de travail : présence, puis rémunération (art. 159), puis votes (participation, proximité, expression), puis les comptages simples.

| Domaine | Vue | Front | Test it | Statut |
|---|---|:-:|:-:|:-:|
| presence | mv_deputes_presence_jour | ✔ | ✔ | 🔎 |
| presence | agg_deputes_presence | ✔ | ✔ | 🔎 |
| presence | agg_deputes_presence_mensuelle | ✔ | ✔ | — |
| presence | agg_deputes_presence_annuelle | ✔ | ✔ | — |
| presence | agg_groupes_presence | ✔ | ✔ | — |
| presence | agg_groupes_presence_mensuelle | ✔ | ✔ | — |
| presence | agg_groupes_presence_annuelle | ✔ | ✔ | — |
| presence | agg_assemblee_presence | ✔ | ✔ | — |
| presence | agg_assemblee_presence_mensuelle | ✔ | ✔ | — |
| presence | agg_assemblee_presence_annuelle | ✔ | ✔ | — |
| presence | agg_assemblee_presence_jour | ✔ | ✔ | — |
| presence | agg_assemblee_presence_jour_semaine | ✔ | ✔ | — |
| reunions | mv_reunions_presence_jour | – | – | 🔎 |
| debats | mv_debats_presence_jour | – | – | 🔎 |
| debats | mv_debats_seances_jours | – | – | 🔎 |
| scrutins | mv_scrutins_presence_jour | – | – | 🔎 |
| scrutins | mv_scrutins_jours | – | – | 🔎 |
| remuneration | mv_deputes_scrutins_solennels_sessions | – | ✔ | — |
| remuneration | agg_assemblee_remuneration_seuil | ✔ | ✔ | — |
| remuneration | mv_deputes_remuneration_jour | – | ✔ | — |
| remuneration | agg_deputes_remuneration_mensuelle | ✔ | ✔ | — |
| remuneration | agg_deputes_remuneration_sessions | ✔ | – | — |
| remuneration | agg_deputes_remuneration | ✔ | ✔ | — |
| remuneration | agg_groupes_remuneration | ✔ | ✔ | — |
| remuneration | agg_assemblee_remuneration | ✔ | – | — |
| remuneration | agg_assemblee_remuneration_sessions | ✔ | – | — |
| remuneration | mv_deputes_scrutins_sessions | – | ✔ | — |
| remuneration | agg_deputes_remuneration_simulation | ✔ | ✔ | — |
| remuneration | agg_assemblee_remuneration_simulation | ✔ | ✔ | — |
| groups | agg_groupes_stats_cohesion_legislature | ✔ | – | ✅ (2026-09-22, recoupement Datan.fr) |
| groups | agg_groupes_stats_cohesion_mensuelle | ✔ | – | ✅ (2026-09-22, recoupement Datan.fr) |
| groups | agg_groupes_stats_participation_legislature | ✔ | – | ☑️ |
| groups | agg_groupes_stats_participation_mensuelle | ✔ | – | ☑️ |
| groups | agg_groupes_stats_proximite_votes_legislature | ✔ | – | ☑️ |
| groups | agg_groupes_stats_proximite_votes_mensuelle | – | – | — |
| groups | agg_groupes_stats_expression_votes | ✔ | – | ☑️ |
| groups | agg_groupes_stats_couverture_scrutins | ✔ | – | ☑️ |
| groups | agg_groupes_stats_votes_positions_politiques | ✔ | – | ☑️ |
| groups | agg_groupes_stats_votes_positions_comptables | – | – | ☑️ |
| groups | agg_groupes_stats_votes_bilan | ✔ | ✔ | — |
| groups | agg_assemblee_stats_participation_legislature | – | – | — |
| deputes | agg_deputes_stats_votes | ✔ | ✔ | — |
| deputes | agg_deputes_cards | ✔ | – | — |
| deputes | agg_deputes_tendances_recentes | ✔ | – | — |
| deputes | agg_deputes_dossiers_contributions | ✔ | – | — |
| deputes | agg_deputes_stats_age | ✔ | – | — |
| groups | agg_groupes_effectifs_current | – | – | ☑️ (« il semble manquer 2 membres, 1 NI, 1 LIOT ») |
| groups | agg_groupes_effectifs_legislature | ✔ | – | ☑️ (même réserve) |
| groups | agg_groupes_fiche_infos | ✔ | – | ☑️ |
| groups | agg_groupes_stats_stabilite | ✔ | – | — |
| groups | agg_groupes_stats_demographie_legislature | – | – | ☑️ |
| groups | agg_groupes_stats_age | ✔ | – | ☑️ |
| groups | agg_groupes_stats_tranche_age | ✔ | – | — |
| groups | agg_groupes_stats_parite | ✔ | – | ☑️ |
| groups | agg_groupes_stats_cumul_mandats | ✔ | – | — |
| groups | agg_groupes_stats_professions | – | – | — |
| groups | agg_groupes_stats_professions_categories | ✔ | – | — |
| groups | agg_groupes_stats_professions_familles | ✔ | – | — |
| groups | agg_groupes_stats_geographie_election | ✔ | – | — |
| groups | agg_groupes_stats_geographie_dep_naissance | ✔ | – | — |
| groups | agg_groupes_stats_geographie_pays_naissance | ✔ | – | — |
| groups | mv_groupes_presidents | ✔ | – | — |
| groups | mv_assemblee_presidents | – | – | — |
| acteurs | agg_acteurs_stats_age | – | – | ☑️ |
| acteurs | agg_acteurs_stats_genre | – | – | — |
| acteurs | agg_acteurs_stats_professions | ✔ | – | — |
| acteurs | agg_acteurs_stats_geographie_election | – | – | — |
| acteurs | agg_acteurs_stats_geographie_naissance | – | – | — |
| calendar | agg_activity_calendar_mv | ✔ | – | — |
| calendar | agg_activity_calendar_details_mv | ✔ | – | — (index unique cassé par les doublons de `amendements_co_auteurs`) |

---

## Fiche : présence d'un député (`agg_deputes_presence` et sa chaîne)

Statut : 🔎 niveau 1 ✔ (décisions du 2026-12-07), niveau 2 ✔ (D1 et D4
corrigés et testés), niveau 3 ✔, niveau 4 à faire. Chiffres mesurés le
2026-12-07 sur la base locale, en législature 17, avant correction.

**Décisions du 2026-12-07** : D1 option (b), D2 option (a), D3 vérifié (voir
ci-dessous), D4 option (b), D5 option (a), D6 oui (front).

### Question

« Sur les jours où l'on pouvait attendre ce député au travail, quelle part de
ces jours a-t-il été vu ? » C'est le KPI `taux_presence` de la fiche député.

### Chaîne de calcul

```
debats_comptes_rendus ──► mv_debats_seances_jours ─┐  (jours où une séance s'est tenue)
scrutins ───────────────► mv_scrutins_jours ───────┤  (scrutins publics par jour)
votes_deputes ──────────► mv_scrutins_presence_jour┤  (votes personnels, hors délégation)
debats_interventions ───► mv_debats_presence_jour ─┤  (paroles, interruptions, présidence)
reunions_participants ──► mv_reunions_presence_jour┤  (présent / excusé / absent en commission)
mandats (ASSEMBLEE, GP) ───────────────────────────┴─► mv_deputes_presence_jour (1 ligne par député × jour)
                                                          └─► agg_deputes_presence (1 ligne par député × législature)
```

### Définitions et formule

Toutes les définitions portent sur le jour, pour un député donné.

- **Le député est en mandat** si le jour tombe entre sa prise de fonction et la fin de son mandat de député (mandat `ASSEMBLEE`).
- **C'est un jour de séance** si une séance s'est réellement tenue ce jour-là : un compte rendu est publié ou au moins un scrutin public a eu lieu. L'agenda ne suffit pas, il marque « Confirmé » des séances annulées.
- **La séance est observable** si c'est un jour de séance avec au moins un scrutin public.
- **Il est convoqué** s'il est membre (mandat en cours) de l'organe réuni ce jour-là, pour une réunion confirmée, déjà tenue, et qui a une liste de présence.
- **Le jour est attendu** s'il est en mandat et que la séance est observable ou qu'il est convoqué.
- **Il est présent en séance** s'il a émis au moins un vote personnel (pour, contre ou abstention, hors délégation), pris la parole, fait une interruption ou présidé la séance.
- **Il est présent en commission** s'il est noté « présent » à une réunion, qu'il soit membre de l'organe ou non.
- **Le jour est présent** s'il est présent en séance ou en commission.

```
taux_presence = #{jours attendus ET présents} / #{jours attendus}
```

Indicateurs secondaires, calculés sur les mêmes lignes :

- `taux_presence_seance` : jours observables où il est présent en séance, rapportés aux jours observables ;
- `taux_presence_commission` : présences rapportées aux convocations, compté en réunions et non en jours ;
- `taux_participation_scrutins` : votes personnels rapportés aux scrutins publics de ses jours de mandat.

La ligne `legislature IS NULL` cumule toutes les législatures du député.

### Choix déjà faits, à confirmer

1. **L'unité est le jour.** Une seule trace suffit à rendre le jour présent : un seul vote sur 40 dans la journée suffit. On compte des jours, pas des séances ni des scrutins. Le taux de participation aux scrutins existe à côté pour cette autre lecture.
2. **Le vote par délégation ne compte pas comme présence.** Article 27 de la Constitution et ordonnance n° 58-1066 : le délégant n'est pas en séance. Ces votes représentent environ 13 % du total.
3. **La position « non-votant » ne compte pas comme présence.** En L17, sur 1 041 jours où un député est « non-votant », 449 n'ont aucune autre trace. Ce sont surtout :
   - la Présidente de l'Assemblée (128 jours) ;
   - des ministres pendant le mois qui suit leur nomination : Ferrari, Bregeon, Caroit, Le Hénanff.

   « Non-votant » est une qualité inscrite d'office, pas une preuve de présence. Le choix est cohérent.
4. **Les jours de séance sans scrutin ne sont pas attendus.** Ce sont les questions au Gouvernement seules, les semaines de contrôle, etc. Ces jours-là on ne voit que les orateurs, environ 100 sur 577 au plus, alors que l'hémicycle est plein. Une prise de parole ces jours-là reste comptée comme présence « non attendue ».
5. **Le taux est une borne basse.** Un député assis dans l'hémicycle mais silencieux, un jour sans vote, est invisible. Aucune source publique ne donne de liste de présence en séance. Le front devrait le dire : « présence minimale constatée ».

### Décisions à prendre

| # | Sujet | Constat chiffré | Options | Recommandation |
|---|---|---|---|---|
| **D1** | Mois qui suit la nomination au Gouvernement | Un député nommé ministre reste député un mois de plus. Article 23 de la Constitution et LO 153, à vérifier : la fin du mandat `ASSEMBLEE` tombe en médiane 30 jours après le début du mandat `GOUVERNEMENT`. Pendant ce mois, il est attendu mais il ne peut pas siéger comme député. En L17 : **40 députés, 640 jours attendus, dont 537 « absents »**, ce qui tire leur taux vers le bas. | (a) Garder : la règle actuelle suit le mandat officiel. (b) Ne plus attendre le député à partir du jour de sa nomination au Gouvernement. | **(b)**. Se baser sur la seule date de début du mandat `GOUVERNEMENT`, car **43 mandats GOUVERNEMENT sur 234 n'ont pas de date de fin** (ex. PA795884). |
| **D2** | Excusé en commission | Les excusés représentent 9,9 % des convocations en L17, les absents 53,3 %. Aujourd'hui, excusé = non présent dans `taux_presence`. Le taux d'excuses est affiché à part. | (a) Garder : le taux mesure une présence brute. (b) Retirer les réunions excusées du dénominateur. | **(a)**. Le front montre déjà `taux_excuses_commission`. Le Règlement de l'AN (art. 42, retenue pour absence en commission) prévoit des excuses : à lire avant de trancher. |
| **D3** | Présidente de l'Assemblée | PA721908 : taux de 51,6 %, présidence de séance 142 jours. Elle apparaît convoquée à **201 réunions de commission**, dont 169 « excusée », dans les commissions des finances, du développement durable, de la culture… Est-elle vraiment membre de ces commissions ? À vérifier dans `mandats`, peut-être un mandat de membre de droit ou une erreur de source. | (a) Corriger les convocations si ces mandats ne sont pas de vrais mandats de membre. (b) L'exclure des classements, avec une mention sur sa fiche. | Vérifier d'abord, puis probablement (a) et (b). |
| **D4** | Réunions en double | 5 paires de réunions en L17 : même organe, même heure, mêmes participants, `uid` différents. Ex. RUANR5L17S2025IDC455366 et …455881. Les convocations sont donc comptées deux fois. | (a) Négliger : l'effet est minime. (b) Dédoublonner par (organe, date_debut) dans `mv_reunions_presence_jour`. | **(b)**, pour un coût faible. |
| **D5** | Toutes législatures | La ligne `legislature IS NULL` additionne les jours des mandats successifs. | (a) Garder. (b) Pondérer chaque législature à égalité. | **(a)** : c'est un ratio de jours, la somme est la bonne lecture. |
| **D6** | Définition affichée | Le libellé « taux de présence » sans précision peut être comparé à d'autres sources qui mesurent autre chose, comme la participation aux scrutins chez Datan. | Ajouter une info-bulle sur le front : « jours de séance avec vote ou de réunion de commission où une présence est attestée ». | Oui. |

### Contrôles déjà passés sur la base (niveau 3)

Tous ces contrôles portent sur la base locale, toutes législatures.

| Contrôle | Résultat |
|---|---|
| `jours_presents ≤ jours_attendus` | 0 violation |
| `votes_personnels + votes_par_delegation ≤ scrutins` | 0 violation |
| `presences + excuses + absences = convocations` | 0 violation |
| aucun taux > 100 | 0 violation |
| députés en mandat un jour observable de L17 | entre 569 et 577 (≤ 577) |
| doublons (réunion, député) dans `reunions_participants` | 0 |
| doublons (scrutin, député) dans `votes_deputes` | 0 |
| doublons de (législature, numéro) dans `scrutins` | 1 seul, et ce n'en est pas un : `VTCGR5L16V1` est le scrutin n° 1 du Congrès (révision constitutionnelle de mars 2024), à côté du n° 1 de l'AN. C'est bien un jour de séance attendu. |
| distribution de `taux_presence` en L17 (655 députés, remplaçants inclus) | min 0, p10 37,4, médiane 57, p90 73,2, max 100 |

### D3 vérifié : la Présidente est bien « membre » selon l'AN

La table `mandats` contient de vrais mandats « Membre » de PA721908 dans les
commissions où elle est convoquée.

- La plupart durent un jour, avec date de début = date de fin : défense, culture, affaires sociales, affaires économiques.
- En finances, les mandats couvrent des périodes de novembre 2025 à octobre 2026.
- Elle est aussi membre et présidente du Comité d'évaluation et de contrôle.

Notre calcul reproduit donc fidèlement la source. Ces désignations sont
publiées par l'AN, et l'AN la note « excusée ». Rien à corriger dans le SQL.
Sa fiche pourrait mentionner qu'en tant que Présidente, son taux n'est pas
comparable à celui des autres députés. C'est un choix du front.

### Ce qui a été changé (niveau 2)

- **D1** : dans `mv_deputes_presence_jour`, la période de mandat est coupée la veille du premier mandat `GOUVERNEMENT` qui commence pendant le mandat de député. Un mandat `GOUVERNEMENT` commencé avant la prise de fonction ne coupe rien : cas d'un ministre élu, ou d'un mandat sans date de fin suivi d'un retour au siège. Effet attendu en L17 : environ 640 jours attendus en moins, dont 537 « absents », sur 40 députés.
- **D4** : dans `mv_reunions_presence_jour`, une seule réunion est retenue par (organe, heure de début), parmi celles qui ont une liste de présence.
- **Tests** : `presence.it.spec.ts` couvre maintenant :
  - un ministre nommé en cours de mandat, avec un ancien mandat `GOUVERNEMENT` sans date de fin ;
  - une réunion publiée deux fois ;
  - `agg_groupes_presence_mensuelle`, qui n'était pas testée.

  Les deux premiers tests échouent sans la correction SQL.
- **D6** est à faire dans le front. Libellé proposé : « Présence minimale constatée : part des jours attendus (séance avec vote, ou réunion d'un organe dont le député est membre) où un vote, une prise de parole ou une présence en commission est enregistré. Un député présent mais silencieux un jour sans vote n'est pas compté. »

### Suite

1. Recréer les vues de la chaîne sur la base, avec `recreateView.ts --stale`, puis relever les nouveaux chiffres.
2. Recouper 3 à 5 députés : le compte de leurs votes et de leurs jours de vote sur le site de l'AN (fiche député, onglet votes), et une comparaison qualitative avec Datan.
3. Ajouter l'en-tête `OK VALIDE (date, méthode)` dans les 17 vues de la chaîne.
