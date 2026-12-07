# Validation des vues d'agrégation

Les vues `agg_*` / `mv_*` sont « la vérité » affichée par le front. Ce fichier
suit, vue par vue, si leur calcul est juste. Une vue est validée quand les
quatre niveaux ci-dessous ont été vérifiés.

| Niveau | Question | Comment on vérifie |
|---|---|---|
| 1. Définition | Mesure-t-on la bonne chose ? | Fiche ci-dessous : question, formule, règles retenues, avec leurs sources (Règlement AN, Constitution, données AN). |
| 2. Implémentation | Le SQL calcule-t-il la définition ? | Test d'intégration à fixtures (`*.it.spec.ts`), valeurs attendues calculées à la main. |
| 3. Données | Les sources sont-elles saines ? | Invariants sur la base réelle (taux dans [0, 100], ≤ 577 députés, sommes cohérentes, pas de doublons). |
| 4. Recoupement | Retrouve-t-on des chiffres publics ? | Quelques cas réels comparés à une source officielle (site AN, montants officiels). |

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
| groups | agg_groupes_stats_cohesion_legislature | ✔ | – | ✅ (2026-09-22, recoupement externe) |
| groups | agg_groupes_stats_cohesion_mensuelle | ✔ | – | ✅ (2026-09-22, recoupement externe) |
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
| calendar | agg_activity_calendar_details_mv | ✔ | – | — |

---

## Fiche : présence d'un député (`agg_deputes_presence` et sa chaîne)

Statut : 🔎 niveaux 1, 2 et 3 ✔ (2026-12-07), niveau 4 à faire.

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
mandats (ASSEMBLEE, GP, GOUVERNEMENT) ─────────────┴─► mv_deputes_presence_jour (1 ligne par député × jour)
                                                          └─► agg_deputes_presence (1 ligne par député × législature)
```

### Définitions et formule

Toutes les définitions portent sur le jour, pour un député donné.

- **Le député est en mandat** si le jour tombe entre sa prise de fonction et la fin de son mandat de député (mandat `ASSEMBLEE`), ou la veille de sa nomination au Gouvernement si elle vient avant (voir règle 6).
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

### Règles retenues (2026-12-07)

1. **L'unité est le jour.** Une seule trace suffit à rendre le jour présent : un seul vote sur 40 dans la journée suffit. Le taux de participation aux scrutins existe à côté pour une lecture par scrutin.
2. **Le vote par délégation ne compte pas comme présence.** Article 27 de la Constitution et ordonnance n° 58-1066 : le délégant n'est pas en séance. Ces votes représentent environ 13 % du total.
3. **La position « non-votant » ne compte pas comme présence.** C'est une qualité inscrite d'office (Présidente de l'Assemblée, ministres pendant le mois qui suit leur nomination), pas une preuve de présence.
4. **Les jours de séance sans scrutin ne sont pas attendus.** Questions au Gouvernement seules, semaines de contrôle, etc. : ces jours-là on ne voit que les orateurs. Une prise de parole ces jours-là reste comptée comme présence « non attendue ».
5. **Le taux est une borne basse.** Un député présent mais silencieux un jour sans vote est invisible : aucune source publique ne donne de liste de présence en séance.
6. **Un député nommé au Gouvernement n'est plus attendu dès sa nomination.** Son mandat de député ne prend fin qu'un mois plus tard (art. 23 de la Constitution, art. LO 153 du code électoral), mais il ne siège plus. La période de mandat est coupée la veille du premier mandat `GOUVERNEMENT` qui commence pendant le mandat de député. On utilise la date de début seulement : 43 mandats `GOUVERNEMENT` sur 234 n'ont pas de date de fin. Un mandat `GOUVERNEMENT` commencé avant la prise de fonction ne coupe rien.
7. **Excusé en commission = non présent.** Le taux mesure une présence brute ; le taux d'excuses est affiché à part (`taux_excuses_commission`).
8. **Les convocations de la Présidente de l'Assemblée sont conservées.** `mandats` contient de vrais mandats « Membre » de PA721908 dans les commissions où elle est convoquée (souvent d'un jour), et l'AN la note « excusée ». Le calcul reproduit la source. Son taux n'est pas comparable à celui des autres députés : c'est au front de le signaler.
9. **Une réunion publiée deux fois compte une fois.** Une seule réunion est retenue par (organe, heure de début), parmi celles qui ont une liste de présence (5 paires en L17, `uid` différents).
10. **Toutes législatures : somme des jours.** La ligne `legislature IS NULL` additionne les jours des mandats successifs, sans pondération.

### Tests (niveau 2)

`presence.it.spec.ts` couvre la chaîne, dont :

- un ministre nommé en cours de mandat, avec un ancien mandat `GOUVERNEMENT` sans date de fin (règle 6) ;
- une réunion publiée deux fois (règle 9) ;
- `agg_groupes_presence_mensuelle`.

### Contrôles sur la base (niveau 3)

Base locale, toutes législatures, 2026-12-07 (données jusqu'au 2026-12-06,
10 363 scrutins en L17), vues recréées avec les règles 6 et 9.

| Contrôle | Résultat |
|---|---|
| aucun jour attendu après une nomination au Gouvernement (règle 6) | 0 ligne |
| réunions publiées deux fois (règle 9) : convocations comptées sur les 125 couples (député, jour) concernés | 430, contre 536 sans la règle |
| `jours_presents ≤ jours_attendus` | 0 violation |
| `votes_personnels + votes_par_delegation ≤ scrutins` | 0 violation |
| `presences + excuses + absences = convocations` | 0 violation |
| aucun taux > 100 | 0 violation |
| députés en mandat un jour observable de L17 | au plus 577 |
| doublons (réunion, député) dans `reunions_participants` | 0 |
| doublons (scrutin, député) dans `votes_deputes` | 0 |
| doublons de (législature, numéro) dans `scrutins` | 1 seul, et ce n'en est pas un : `VTCGR5L16V1` est le scrutin n° 1 du Congrès (révision constitutionnelle de mars 2024), à côté du n° 1 de l'AN. |
| distribution de `taux_presence` en L17 (657 députés, remplaçants inclus) | p10 37,5, médiane 56,8, p90 72,9 |

### Reste à faire

1. Niveau 4 : recouper quelques cas réels avec le site de l'AN (liste de présence d'une réunion de commission comparée à son compte rendu).
2. Front : préciser le libellé du taux, par exemple « Présence minimale constatée : part des jours attendus (séance avec vote, ou réunion d'un organe dont le député est membre) où un vote, une prise de parole ou une présence en commission est enregistré. »
3. Ajouter l'en-tête `OK VALIDE (date, méthode)` dans les 17 vues de la chaîne.
