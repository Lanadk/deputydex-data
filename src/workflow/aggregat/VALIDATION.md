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
| presence | mv_deputes_presence_jour | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_deputes_presence | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_deputes_presence_mensuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_deputes_presence_annuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_groupes_presence | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_groupes_presence_mensuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_groupes_presence_annuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_assemblee_presence | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| acteurs | agg_assemblee_parite_mensuelle | ✔ | – | — |
| presence | agg_assemblee_presence_mensuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_assemblee_presence_annuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_assemblee_presence_jour | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| presence | agg_assemblee_presence_jour_semaine | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| reunions | mv_reunions_presence_jour | – | – | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| debats | mv_debats_presence_jour | – | – | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| debats | mv_debats_seances_jours | – | – | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| scrutins | mv_scrutins_presence_jour | – | – | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| scrutins | mv_scrutins_jours | – | – | ✅ (2026-12-08, fixtures + invariants + recoupement AN) |
| remuneration | mv_deputes_scrutins_solennels_sessions | – | ✔ | ✅ |
| remuneration | agg_assemblee_remuneration_seuil | ✔ | ✔ | ✅ |
| remuneration | mv_deputes_remuneration_jour | – | ✔ | ✅ |
| remuneration | agg_deputes_remuneration_mensuelle | ✔ | ✔ | ✅ |
| remuneration | agg_deputes_remuneration_sessions | ✔ | – | ✅ |
| remuneration | agg_deputes_remuneration | ✔ | ✔ | ✅ |
| remuneration | agg_groupes_remuneration | ✔ | ✔ | ✅ |
| remuneration | agg_assemblee_remuneration | ✔ | – | ✅ |
| remuneration | agg_assemblee_remuneration_sessions | ✔ | – | ✅ |
| remuneration | mv_deputes_scrutins_sessions | – | ✔ | ✅ |
| remuneration | agg_deputes_remuneration_simulation | ✔ | ✔ | ✅ |
| remuneration | agg_assemblee_remuneration_simulation | ✔ | ✔ | ✅ |
| badges | agg_deputes_badges | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants) |
| badges | agg_groupes_badges | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants) |
| groups | agg_groupes_stats_cohesion_legislature | ✔ | ✔ | ✅ (2026-12-11, fixtures + invariants) |
| groups | agg_groupes_stats_cohesion_mensuelle | ✔ | ✔ | ✅ (2026-12-11, fixtures + invariants) |
| groups | agg_groupes_stats_participation_legislature | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| groups | agg_groupes_stats_participation_mensuelle | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| groups | agg_groupes_stats_proximite_votes_legislature | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| groups | agg_groupes_stats_proximite_votes_mensuelle | – | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| groups | agg_groupes_stats_expression_votes | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| groups | agg_groupes_stats_couverture_scrutins | ✔ | ✔ | ✅ (2026-12-09, fixtures + invariants) |
| groups | agg_groupes_stats_votes_positions_politiques | ✔ | ✔ | ✅ (2026-12-09, fixtures + invariants) |
| groups | ~~agg_groupes_stats_votes_positions_comptables~~ | – | – | supprimée (2026-12-09) |
| groups | agg_groupes_stats_votes_bilan | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| groups | agg_assemblee_stats_participation_legislature | – | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| deputes | agg_deputes_stats_votes | ✔ | ✔ | ✅ (2026-12-08, fixtures + invariants) |
| scrutins | mv_scrutins_groupes_positions | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants) |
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
| amendements | mv_amendements_issues | – | – | — |
| amendements | mv_amendements_volumes | – | – | — |
| amendements | agg_assemblee_amendements | ✔ | ✔ | — |
| amendements | agg_assemblee_amendements_dossiers | ✔ | – | — |
| amendements | agg_deputes_amendements | ✔ | ✔ | — |
| amendements | agg_groupes_amendements | ✔ | ✔ | — |
| amendements | agg_groupes_amendements_cosignatures | ✔ | ✔ | — |
| dossiers | mv_dossiers_scrutins | – | – | — |
| dossiers | mv_dossiers_debats | – | – | — |
| debats | agg_debats | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| debats | agg_debats_camps | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| debats | agg_debats_orateurs | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| debats | agg_deputes_debats | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| presence | agg_methodologie_mesures | ✔ | ✔ | — |
| questions | agg_assemblee_questions | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| questions | agg_assemblee_questions_ministeres | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| questions | agg_assemblee_questions_reponses | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| questions | agg_assemblee_questions_themes | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| questions | agg_deputes_questions | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| questions | agg_deputes_questions_themes | – | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| questions | agg_groupes_questions | ✔ | ✔ | ✅ (2026-12-26, fixtures + invariants + recoupement AN) |
| score | mv_deputes_score_valeurs | – | – | — |
| score | agg_deputes_score | ✔ | – | — |
| score | agg_deputes_score_themes | ✔ | – | — |
| score | agg_groupes_score | ✔ | – | — |
| score | agg_groupes_score_themes | ✔ | – | — |

---

## Fiche : présence d'un député (`agg_deputes_presence` et sa chaîne)

Statut : ✅ validée le 2026-12-08, les 17 vues de la chaîne portent l'en-tête `OK VALIDE`. Niveaux 1, 2 et 3 ✔. Niveau 4 ✔ pour les scrutins et les commissions. Le calendrier des séances n'a pas été comparé au site de l'AN, seulement recoupé entre nos deux sources open data (décision du 2026-12-08 : suffisant).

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

- **Le député est en mandat** si le jour tombe entre sa prise de fonction et la fin de son mandat de député (mandat `ASSEMBLEE`), hors des jours où il est membre du Gouvernement (voir règle 6).
- **C'est un jour de séance** si une séance s'est réellement tenue ce jour-là : un compte rendu est publié ou au moins un scrutin public a eu lieu. L'agenda ne suffit pas, il marque « Confirmé » des séances annulées.
- **La séance est observable** si c'est un jour de séance avec au moins un scrutin public autre qu'une motion de censure (voir règle 11).
- **Il est convoqué** s'il est membre (mandat en cours) de l'organe réuni ce jour-là, pour une réunion confirmée, déjà tenue, et qui a une liste de présence.
- **Le jour est attendu** s'il est en mandat et que la séance est observable ou qu'il est convoqué.
- **Il est présent en séance** s'il a émis au moins un vote personnel (pour, contre ou abstention, hors délégation, motions de censure comprises), pris la parole, fait une interruption ou présidé la séance.
- **Il est présent en commission** s'il est noté « présent » à une réunion, qu'il soit membre de l'organe ou non.
- **Le jour est présent** s'il est présent en séance ou en commission.

```
taux_presence = #{jours attendus ET présents} / #{jours attendus}
```

Indicateurs secondaires, calculés sur les mêmes lignes :

- `taux_presence_seance` : jours observables où il est présent en séance, rapportés aux jours observables ;
- `taux_presence_commission` : présences rapportées aux convocations, compté en réunions et non en jours ;
- `taux_participation_scrutins` : votes personnels rapportés aux scrutins publics de ses jours de mandat, motions de censure exclues des deux côtés (règle 12), non-votants statutaires retirés du dénominateur (règle 13).

La ligne `legislature IS NULL` cumule toutes les législatures du député.

### Règles retenues (2026-12-07)

1. **L'unité est le jour.** Une seule trace suffit à rendre le jour présent : un seul vote sur 40 dans la journée suffit. Le taux de participation aux scrutins existe à côté pour une lecture par scrutin.
2. **Le vote par délégation ne compte pas comme présence.** Article 27 de la Constitution et ordonnance n° 58-1066 : le délégant n'est pas en séance. Ces votes représentent environ 13 % du total.
3. **La position « non-votant » ne compte pas comme présence.** C'est une qualité inscrite d'office (Présidente de l'Assemblée, ministres pendant le mois qui suit leur nomination), pas une preuve de présence.
4. **Les jours de séance sans scrutin ne sont pas attendus.** Questions au Gouvernement seules, semaines de contrôle, etc. : ces jours-là on ne voit que les orateurs. Une prise de parole ces jours-là reste comptée comme présence « non attendue ».
5. **Le taux est une borne basse.** Un député présent mais silencieux un jour sans vote est invisible : aucune source publique ne donne de liste de présence en séance.
6. **Un député nommé au Gouvernement n'est pas attendu pendant ses fonctions ministérielles.** Son mandat de député ne prend fin qu'un mois plus tard (art. 23 de la Constitution, art. LO 153 du code électoral), mais il ne siège plus. Les jours compris dans un mandat `GOUVERNEMENT` commencé pendant le mandat de député ne sont pas attendus ; sans date de fin (43 mandats `GOUVERNEMENT` sur 234), la fenêtre court jusqu'à la fin du mandat de député. Un mandat `GOUVERNEMENT` commencé avant la prise de fonction ne retire rien. Révisé le 2026-12-08 : la règle coupait auparavant tout le reste du mandat dès la nomination, ce qui retirait à tort les jours d'un ministre redevenu député (PA2960, ministre 5 jours dans le Gouvernement Lecornu I en octobre 2025 : 158 jours attendus avant, 236 après).
7. **Excusé en commission = non présent.** Le taux mesure une présence brute ; le taux d'excuses est affiché à part (`taux_excuses_commission`).
8. **Les convocations de la Présidente de l'Assemblée sont conservées.** `mandats` contient de vrais mandats « Membre » de PA721908 dans les commissions où elle est convoquée (souvent d'un jour), et l'AN la note « excusée ». Le calcul reproduit la source. Son taux n'est pas comparable à celui des autres députés : c'est au front de le signaler.
9. **Une réunion publiée deux fois compte une fois.** Une seule réunion est retenue par (organe, heure de début), parmi celles qui ont une liste de présence (5 paires en L17, `uid` différents).
10. **Toutes législatures : somme des jours.** La ligne `legislature IS NULL` additionne les jours des mandats successifs, sans pondération.
11. **Une motion de censure ne rend pas une séance observable** (2026-12-08). Seuls les votes « pour » sont enregistrés (art. 49, al. 2 de la Constitution : « Seuls sont recensés les votes favorables à la motion de censure ») : un jour où l'on n'a voté que des censures, les députés qui ne la soutiennent pas sont invisibles. Ces jours ne sont pas « attendus » (même logique que la règle 4). Voter une censure reste une présence en séance (`votes_censure`). 19 jours concernés (13 en L16, 6 en L17).
12. **Les motions de censure sortent de la participation aux scrutins** (2026-12-08). Ne pas voter une censure est un choix politique, pas une absence : elles ne comptent ni dans `scrutins` ni dans `votes_personnels` / `votes_par_delegation`. 57 scrutins sur environ 14 400. Même choix que la rémunération (art. 159, scrutins `SPO` / `SPS`). Expliqué dans le front (deputydex#242 : légende des formules et textes de méthode).
13. **Les non-votants statutaires sortent du dénominateur de la participation aux scrutins** (2026-12-08). Une position « non-votant » de cause `MG` (membre du Gouvernement), `PAN` (Présidente de l'Assemblée) ou `PSE` (président de séance) est imposée par la fonction : le député ne pouvait pas voter. Ces scrutins ne comptent pas dans les scrutins attendus (`scrutins_jour - non_votants_statutaires`). Même règle que la fiche « participation aux votes », qui recoupe ce taux député par député.

### Tests (niveau 2)

`presence.it.spec.ts` couvre la chaîne, dont :

- un ministre nommé en cours de mandat, avec un ancien mandat `GOUVERNEMENT` sans date de fin (règle 6) ;
- un ministre quelques jours seulement, de nouveau attendu après la fin de ses fonctions (règle 6 révisée) ;
- un non-votant statutaire retiré du dénominateur (règle 13) ;
- une réunion publiée deux fois (règle 9) ;
- des motions de censure : un jour avec un scrutin ordinaire et une censure, un jour de censure seule votée, un jour de censure seule non votée (règles 11 et 12) ;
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

### Vues dérivées : cohérence entre vues (niveau 3, 2026-12-08)

Les 10 vues `agg_{deputes,groupes,assemblee}_presence_{mensuelle,annuelle,jour,jour_semaine}`
ne font que regrouper `mv_deputes_presence_jour` (même définition, niveau 1).
Contrôle : la somme des lignes « enfant » redonne la ligne « parent » pour les
18 colonnes additives (jours, convocations, votes, paroles…).

| Contrôle | Résultat |
|---|---|
| `agg_deputes_presence` : ligne `legislature IS NULL` = somme des législatures | ✔ |
| mensuelle, annuelle civile / parlementaire / mandat → `agg_deputes_presence` | ✔ |
| `agg_deputes_presence` → `agg_assemblee_presence` (par législature et NULL) | ✔ |
| mensuelle, annuelle (3 découpages), jour → `agg_assemblee_presence` | ✔ |
| `agg_groupes_presence` = lignes de la mv avec groupe ; mensuelle, annuelle → groupes | ✔ |
| `jour_semaine` : somme des jours = jours de `agg_assemblee_presence_jour` | ✔ (768 / 538) |
| taux dans [0, 100], présents ≤ attendus, taux null ⇔ 0 attendu (9 vues) | ✔ |
| ≤ 577 députés en mandat / attendus par jour | ✔ |
| scrutins des jours observables = `mv_scrutins_jours` | ✔ |
| bornes des années civiles (1er janv.) et parlementaires (1er oct. → 30 sept.) | ✔ |
| lignes sans groupe | 1 ligne en L16, jamais attendue |

Lectures (L17) : taux Assemblée 56,1 %, en séance 49,9 %. Les 14 groupes vont de
45,9 % (LIOT, UDR) à 61,9 % (LFI-NFP). Le groupe « À Droite » (PO845520,
18/07 → 11/09/2024, devenu UDR) n'a aucun jour de séance observable : pas
d'effectif moyen, seulement les commissions. Les deux UDR (PO847173, PO872880)
sont deux organes successifs (renommage du 05/09/2025). Le mardi et le mercredi sont les
jours les plus présents (68 % et 74 %), le vendredi le moins (34 %).

Ces contrôles ont révélé les jours où l'on n'a voté que des motions de censure
(taux du jour de 14 à 52 %, seuls les « pour » étant visibles) : d'où les règles
11 et 12. Après recréation des vues (2026-12-08), tous les contrôles ci-dessus
repassent. Effet :

| | avant | après |
|---|---|---|
| taux de présence Assemblée L16 | 59,1 % | 60,6 % |
| taux de présence Assemblée L17 | 56,1 % | 56,3 % |
| participation aux scrutins L16 / L17 | 23,2 / 21,3 % | 23,1 / 21,2 % |
| écart par député en L17 (présence) | | jusqu'à ±2,7 points |

### Recoupement avec le site de l'AN (niveau 4, 2026-12-08)

Pour chaque brique de la présence, des cas réels L17 ont été comparés à la page publique correspondante sur assemblee-nationale.fr.

| Cas | Site de l'AN | Base | Résultat |
|---|---|---|---|
| Scrutin n° 3709 (13/11/2025, amendement PLF 2026) | 41 pour, 176 contre, 50 abstentions, 2 non-votants (présidente de séance, Présidente de l'AN) | 41 / 176 / 50 / 2 | ✔ |
| Scrutin n° 10363 (07/12/2026, ensemble CMP) | 124 / 22 / 29, 2 non-votants (président de séance, Présidente de l'AN) | 124 / 22 / 29 / 2 | ✔ |
| Commission des finances, 13/11/2025 14 h (CR n° 38) | 35 présents, 4 excusés, 6 « assistaient également » | 41 « présent » : les 35 membres et les 6 non-membres (`presences_hors_mandat`), 4 excusés, mêmes noms | ✔ |
| Commission des affaires étrangères, 05/11/2025 16 h 30 (CR n° 14) | 22 présents, 14 excusés, 1 « assistait également » (Cathala) | 23 « présent » dont Cathala non-membre, 14 excusés, mêmes noms | ✔ |

Observations :

- **Les « absents » ne figurent pas dans le compte rendu.** Le CR ne liste que les présents et les excusés. Les absents de l'open data (34 et 35 ici) sont les autres membres, ce qui est cohérent avec `convocations`.
- **Les homonymes sont bien distingués.** Arnaud Bonnet (PA841885, non-membre présent) et Nicolas Bonnet (PA841507, membre absent) sont deux personnes distinctes, de même que Jean-René Cazeneuve (présent) et Pierre Cazeneuve (absent). La jointure se fait par `acteur_uid`, jamais par nom.
- **Les mises au point ne changent pas le vote.** Exemple sur le 10363 : 4 députés disent avoir voulu voter « pour », mais l'AN ne modifie pas le décompte. Nous reproduisons le décompte officiel. Un député qui n'apparaît que par une mise au point reste invisible ce jour-là, ce qui va dans le sens de la règle 5 (borne basse).
- **Calendrier des séances : pas comparé au site.** La page de session des comptes rendus de séance dépasse la taille lisible et la pagination n'a pas pu être parcourue. Recoupement interne en novembre 2025 : les 17 jours de scrutin ont tous un compte rendu (`mv_debats_seances_jours`), et un jour a un compte rendu sans scrutin (25/11), donc jour de séance non observable. Ces deux sources open data sont indépendantes l'une de l'autre.

### Reste à faire

1. (Facultatif) Niveau 4, calendrier : comparer une liste de jours de séance (ex. novembre 2025) avec le site de l'AN ou le JO Débats, depuis un navigateur.
2. Front : préciser le libellé du taux, par exemple « Présence minimale constatée : part des jours attendus (séance avec vote, ou réunion d'un organe dont le député est membre) où un vote, une prise de parole ou une présence en commission est enregistré. »

---

## Fiche : proximité de vote entre groupes (`agg_groupes_stats_proximite_votes_legislature` et `_mensuelle`)

Statut : ✅ validée le 2026-12-08, les 2 vues portent l'en-tête `OK VALIDE`. Niveaux 1, 2 et 3 ✔. Niveau 4 : aucune source officielle ne publie de proximité entre groupes ; les décomptes par groupe sont ceux de l'open data de l'AN, vérifiés sur le fichier brut (scrutin 10307).

### Question

« Sur les scrutins où deux groupes ont pris position, à quelle fréquence ont-ils pris la même ? » Lue par le front (thème « Proximité entre groupes » des chiffres clés : paires les plus proches et les plus éloignées, radar, proximité avec le groupe de référence du gouvernement).

### Définitions et formule

- **Position d'un groupe sur un scrutin** : la plus fréquente parmi ses votes exprimés (pour, contre, abstention, délégations comprises), d'après les décomptes `scrutins_groupes_agregats`.
- **Pas de position** : aucun vote exprimé, ou égalité entre les deux positions les plus fréquentes. Le groupe sort de la comparaison sur ce scrutin.
- **Scrutins comparés d'une paire** : scrutins publics de l'Assemblée (`SPO`, `SPS`) où les deux groupes ont une position.

```
taux_proximite = #{scrutins comparés où les positions sont identiques} / #{scrutins comparés}
```

La vue mensuelle découpe les mêmes lignes par mois du scrutin ; la somme des mois redonne la législature. Le front additionne les paires d'un groupe renommé (lignée `groupe-lineage.constants.ts`) et exclut les non-inscrits.

### Règles retenues (2026-12-08)

1. **La position est recalculée depuis les décomptes**, comme pour la cohésion. Le champ publié `scrutins_groupes.position_majoritaire` n'est plus lu :
   - il vaut « pour » quand aucun membre n'a voté (5 045 lignes en L16, 11 216 en L17) : deux groupes absents paraissaient d'accord ;
   - en L17, il contredit le décompte sur 3 444 lignes (environ 3 %). Exemple vérifié dans le fichier brut de l'AN : scrutin 10307, groupe EPR, `positionMajoritaire` « pour » avec 2 pour et 13 contre. En L16, 2 lignes seulement.
2. **Égalités et groupes sans vote exprimé : pas de position** (808 égalités en L16, 2 456 en L17).
3. **Scrutins de l'Assemblée seulement (`SPO`, `SPS`)**, comme la rémunération :
   - motions de censure exclues : seuls les « pour » y sont recensés (art. 49, al. 2 de la Constitution), tous les groupes y paraissaient d'accord ;
   - Congrès exclu (`VTCGR5L16V1`, révision constitutionnelle de mars 2024) : les groupes du Sénat y votent aussi, ce qui ajoutait 135 paires « TBD » en L16.
4. **Aucun seuil de votants** (décision du 2026-12-08) : un seul vote exprimé donne une position. Un seuil de 5, comme la cohésion, rendait les positions plus représentatives mais réduisait trop les scrutins comparés des petits groupes (LIOT–EPR : 7 753 → 1 705 ; GDR–UDR : 2 181 → 205).

### Tests (niveau 2)

`proximite.it.spec.ts` : trois groupes, six scrutins sur deux mois, position publiée volontairement fausse (« pour » partout) : position sur un seul vote, groupe sans vote exprimé, égalité, motion de censure, Congrès, position contredisant le champ publié. Valeurs attendues calculées à la main, pour la législature et par mois.

### Contrôles sur la base (niveau 3, 2026-12-08)

Base locale, L16 et L17, après recréation des vues (65 paires en L16, 89 en L17).

| Contrôle | Résultat |
|---|---|
| législature = somme des mois (scrutins comparés et alignés) | ✔ 0 écart |
| scrutins comparés > 0, alignés ≤ comparés, taux dans [0, 1] et = alignés / comparés | ✔ 0 écart |
| doublons (scrutin, groupe) dans `scrutins_groupes_agregats` | ✔ 0 |
| aucune motion de censure comptée | ✔ 0 écart |
| recalcul indépendant depuis les votes individuels (`votes_deputes`) = vue | ✔ 0 écart |
| décomptes par groupe = votes individuels publiés sous le groupe | 24 lignes sur 45 175 en L16, 12 sur 124 224 en L17 (voir ci-dessous) |

Écarts entre décomptes et votes individuels, sans effet sur les positions (le recalcul depuis les votes donne les mêmes paires) :

- L16 : le scrutin du Congrès (20 lignes, sans votes individuels, désormais exclu) et 4 lignes GDR-NUPES (scrutins 1927, 1929, 1930, 1948) où le décompte compte un vote de plus que la liste nominative ;
- L17 : 12 lignes du groupe technique des non-inscrits (`PO0`, scrutins 489 à 501), sous lequel `votes_deputes` range bien plus de votes que le décompte. Les non-inscrits sont exclus par le front ; à creuser à l'import des votes.

Effet (paires lues par le front, au moins 500 scrutins comparés) : L16 bouge peu (moyenne 52,6 → 52,7 %). En L17, moyenne 50,4 → 51,5 %, et jusqu'à 18 points sur une paire :

| Paire L17 | avant | après |
|---|---|---|
| EPR – LIOT | 61,9 | 79,7 |
| GDR – UDDPLR | 31,3 | 15,6 |
| DEM – LIOT | 67,3 | 80,6 |
| EPR – DEM | 80,9 | 91,8 |
| RN – UDR | 86,8 | 94,1 |
| RN – LFI-NFP | 18,5 | 16,8 |

Paires extrêmes L17 après correction : les plus proches RN–UDR 94,1, RN–UDDPLR 92,8, EPR–DEM 91,8 ; les plus éloignées ECOS–UDDPLR 13,7, LFI-NFP–UDDPLR 13,8, GDR–UDDPLR 15,6.

### Reste à faire

1. Front : la phrase de méthode (« sur les scrutins où les deux se sont exprimés ») est juste ; y ajouter que les égalités ne donnent pas de position, et que censures et Congrès sont exclus.

---
## Fiche : cohésion des groupes (`agg_groupes_stats_cohesion_legislature` et `_mensuelle`)

Statut : ✅ validée le 2026-12-11, les 2 vues portent l'en-tête `OK VALIDE`. Niveaux 1, 2 et 3 ✔. Niveau 4 : l'AN ne publie pas de cohésion par groupe ; les décomptes par groupe sont ceux de l'open data, recoupés avec les votes individuels.

### Question

« Quand les membres d'un groupe votent, à quel point votent-ils dans le même sens ? » Lue par le front : thème « La cohésion des groupes » des chiffres clés (classement, groupes extrêmes, évolution mensuelle) et page d'un groupe.

### Définitions et formule

Pour un groupe et un scrutin, d'après les décomptes `scrutins_groupes_agregats` (délégations comprises) : Y = pour, N = contre, A = abstentions, T = Y + N + A. La position majoritaire est recalculée (max(Y, N, A)), le champ publié `position_majoritaire` n'est pas lu (voir fiche proximité).

Deux mesures sont calculées :

```
taux_alignement = moyenne des scrutins de  max(Y, N, A) / T                       (de 1/3 à 1)
taux_cohesion   = moyenne des scrutins de  (max(Y, N, A) - 0,5 × (T - max)) / T    (de 0 à 1)
```

- **Part alignée** (`taux_alignement`) : part des votants qui suivent la position majoritaire du groupe. C'est la mesure mise en avant par le front (« 91 % des votes suivent la ligne du groupe »).
- **Agreement Index** (`taux_cohesion`) de Hix, Noury et Roland (2005) : l'indicateur de référence des études parlementaires. Il pénalise chaque vote minoritaire pour placer à 0 le groupe le plus divisé possible (trois tiers égaux). Le front le cite à côté, comme indice de cohésion.
- Sur un scrutin, `indice = 1,5 × part - 0,5`. Les moyennes étant non pondérées, la relation tient aussi pour le groupe : les deux mesures donnent le même classement.

Exemple : 8 pour et 2 contre, part alignée 80 %, indice (8 - 1) / 10 = 0,70.

### Règles retenues (2026-12-11)

1. **Moyenne non pondérée des scrutins** : chaque scrutin compte pour une observation, quel que soit son nombre de votants. Le ratio des sommes reste disponible (`nb_votes_alignes / nb_votes_eligibles`).
2. **Au moins 5 votants du groupe** sur le scrutin. Un scrutin où un ou deux membres votent est unanime par construction et ne dit rien de la cohésion. Le seuil pèse surtout sur les petits groupes : LIOT L17 a 8 338 scrutins avec au moins un votant, 1 778 avec au moins 5 ; sans seuil, son indice passerait de 0,78 à 0,86.
3. **Scrutins publics de l'Assemblée seulement (`SPO`, `SPS`)**, comme la proximité et l'expression :
   - motions de censure exclues : seuls les « pour » y sont recensés (art. 49, al. 2 de la Constitution), chaque groupe y paraissait unanime (197 lignes à 1,0) ;
   - Congrès exclu (`VTCGR5L16V1`) : 9 groupes du Sénat entraient dans la vue en L16.
4. **Égalité** : la part alignée vaut la part de l'une des positions à égalité (3 pour, 3 contre : 50 %).

### Tests (niveau 2)

`cohesion.it.spec.ts`, législature fictive 90, deux groupes et cinq scrutins sur deux mois : scrutin solennel, groupe sous le seuil de 5 votants, partage en trois, égalité, motion de censure, Congrès. Valeurs attendues calculées à la main : GA part 0,5667, indice 0,35 ; GB part 0,875, indice 0,8125 ; et par mois.

### Contrôles sur la base (niveau 3, 2026-12-11)

Base locale, L16 et L17, après recréation des vues (26 lignes par législature, 518 lignes mensuelles).

| Contrôle | Résultat |
|---|---|
| part dans [1/3, 1], indice dans [0, 1], alignés ≤ votants ≤ 3 × alignés | ✔ 0 écart |
| indice = 1,5 × part - 0,5 (à l'arrondi près) | ✔ 0 écart |
| doublons (groupe, législature) et (groupe, législature, mois) | ✔ 0 |
| législature = somme des mois (scrutins, votants, alignés) ; taux = moyenne des mois pondérée par les scrutins | ✔ 0 écart (≤ 0,0001 d'arrondi) |
| recalcul indépendant depuis les votes individuels (`votes_deputes`) | ✔ 0 écart, sauf `PO0` en L17 (défaut connu, voir fiche expression) |

Effet de l'exclusion des censures et du Congrès sur l'indice : au plus 0,16 point (GDR-NUPES L16), 0,59 pour NI-16 ; les 9 groupes du Sénat sortent de L16.

Résultats L17 (hors non-inscrits) :

| Groupe | part alignée | indice |
|---|---|---|
| LFI-NFP | 98,9 % | 0,984 |
| RN | 98,5 % | 0,977 |
| ECOS | 97,0 % | 0,956 |
| EPR | 95,1 % | 0,927 |
| DR | 92,4 % | 0,886 |
| HOR | 90,8 % | 0,862 |
| LIOT | 85,4 % | 0,781 |

### Reste à faire

1. ~~**Front :** afficher `taux_alignement` comme chiffre principal et `taux_cohesion` comme indice de Hix sur 100, avec sa définition ; préciser que censures et Congrès sont exclus.~~ Fait (branche front `feat/cohesion-part-alignee`). À déployer après ces vues : le front lit la colonne `taux_alignement`.
2. **Données :** la ligne `PO0` (NI, L17, 9 scrutins) vient du défaut des scrutins 489 à 501 ; le front l'exclut déjà.

---
## Fiche : couverture des scrutins et positions de vote des groupes (`agg_groupes_stats_couverture_scrutins`, `agg_groupes_stats_votes_positions_politiques`)

Statut : ✅ validées le 2026-12-09, en-têtes `OK VALIDE`. Niveaux 1, 2 et 3 ✔. Niveau 4 : sans objet (l'AN ne publie pas ces chiffres par groupe ; les totaux redonnent les votes individuels publiés).

### Questions

- Couverture : « combien de scrutins le groupe a-t-il connus ? ». Le front affiche `nb_scrutins_couverts` sur la page d'un groupe (« scrutins de la législature »). Le taux n'est pas lu.
- Positions : « quand ses membres votent, quelle part de pour, de contre et d'abstentions ? ». Lue par le front (thème « Positions de vote » des chiffres clés).

### Ce qui a changé (2026-12-09)

| Vue | Avant | Après |
|---|---|---|
| couverture | scrutins où le groupe est listé dans `scrutins_groupes`, censures comprises ; dénominateur : tous les scrutins | scrutins `SPO`/`SPS` dont la date est comprise entre la création et la dissolution du groupe (`organes.date_debut` / `date_fin`, bornes incluses, organes de type `GP`) ; dénominateur : scrutins `SPO`/`SPS` de la législature |
| positions | votes individuels pour / contre / abstention, tous types de scrutin | mêmes votes, scrutins `SPO`/`SPS` seulement |
| `agg_groupes_stats_votes_positions_comptables` | répartition depuis les décomptes, avec `non_votants_volontaires` | supprimée : lue par aucun écran, et elle comptait chaque abstention deux fois (le champ recopie les abstentions) |

Pourquoi ne plus lire `scrutins_groupes` pour la couverture :
- un groupe y est listé même sans aucun vote (11 216 lignes sans vote en L17, 5 045 en L16) : être listé ne dit rien de plus que « le groupe existait » ;
- les 12 scrutins de L17 publiés sous `PO0` (n° 489 à 501) en manquaient à tous les groupes ;
- les groupes du Sénat (Congrès) entraient dans `ref_groupes` avec 100 % de couverture.

Pour les positions, les censures ne publient que des « pour » (4 656 votes en L16, 4 037 en L17, surtout de l'opposition) : elles gonflaient la part de « pour ». La source (votes individuels, délégations comprises) est gardée : les décomptes par groupe ont les mêmes défauts (`PO0`), et la part pour + contre redonne le taux d'expression.

### Tests (niveau 2)

`couverture-positions.it.spec.ts`, législature fictive 91, six scrutins dont une censure et un Congrès. Cas couverts :
- couverture : groupe présent tout le mois (4 / 4), groupe dissous le jour d'un scrutin (compté, 2 / 4), successeur créé le lendemain (2 / 4), groupe listé dans des scrutins mais sans dates d'organe (0), groupe du Sénat (0) ;
- positions : délégation comptée, non-votant (président de séance) ignoré, « pour » de la censure ignorés, abstention au Congrès ignorée. GA : 3 pour, 2 contre, 1 abstention sur 6 votes (50 / 33,33 / 16,67 %) ; GC : 1 pour, 1 abstention (50 / 50 %).

### Contrôles sur la base (niveau 3, 2026-12-09)

| Contrôle | Résultat |
|---|---|
| couverture : couverts ≤ scrutins de la législature, taux dans [0, 100], pas de doublon (groupe, législature) | ✔ 0 écart |
| couverture : recalcul indépendant depuis les appartenances (au moins un membre à la date du scrutin) | ✔ 0 écart |
| couverture : groupes successifs = législature | ✔ L16 SOC-NUPES 2 779 + SOC 1 292 = 4 071 ; L17 UDR 3 043 + UDDPLR 7 297 = 10 340 |
| couverture : groupes présents toute la législature | ✔ 4 071 (L16) et 10 340 (L17), soit tous les scrutins `SPO`/`SPS` |
| positions : pourcentages dans [0, 100], somme à 100 par groupe, nb_votes = total_votes, pas de doublon | ✔ 0 écart |
| positions : somme des groupes = votes individuels `SPO`/`SPS` de la législature, par position | ✔ 0 écart (L16 266 043 / 292 935 / 35 286 ; L17 651 335 / 747 304 / 91 090) |
| positions : part pour + contre = taux d'expression | ✔ sauf L16 GDR-NUPES (92,95 contre 92,94, décompte ≠ liste nominative, voir fiche expression) et L17 `NI` / `PO0` (98,10 contre 98,47, défaut `PO0`) |

Défauts de l'open data relevés, sans effet sur la couverture (qui lit les dates des organes) :
- L16 : après le renommage SOC-NUPES → SOC (19/10/2023), 549 votes de groupe restent publiés sous SOC-NUPES (novembre 2023 à mars 2024), et 8 sont publiés sous SOC le 14/12/2022, avant sa création. Ils pèsent sur les positions, l'expression et la cohésion de ces deux groupes ;
- L17 : défaut `PO0` (voir fiche expression).

Résultats L17 (positions, %) :

| Groupe | pour | contre | abstention |
|---|---|---|---|
| EPR | 29,92 | 68,47 | 1,62 |
| RN | 50,68 | 40,17 | 9,15 |
| LFI-NFP | 47,75 | 47,46 | 4,79 |
| UDDPLR | 48,36 | 40,92 | 10,72 |

### Reste à faire

1. **Front :** dans le thème « Positions de vote », remplacer « des votes exprimés » par « des votes » (une abstention n'est pas un suffrage exprimé).
2. **Prod :** `agg_groupes_stats_votes_positions_comptables` est retirée du registre ; `syncViews.ts` la supprime de la base au déploiement (voir `aggregat/repo.md`).

---
## Fiche : expression des votes des groupes (`agg_groupes_stats_expression_votes`)

Statut : ✅ validée le 2026-12-08, en-tête `OK VALIDE`. Niveaux 1, 2 et 3 ✔. Niveau 4 : l'AN ne publie pas de taux par groupe ; les décomptes par groupe sont ceux de l'open data, et leur somme redonne le décompte global des scrutins (L16 : 0 écart).

### Question

« Quand les membres d'un groupe votent, à quelle fréquence tranchent-ils (pour ou contre) plutôt que de s'abstenir ? » Lue par le front (thème « L'expression des votes » des chiffres clés : classement et groupes extrêmes).

### Ce que mesurait l'ancienne vue, et pourquoi elle est redéfinie

L'ancienne formule était (pour + contre + abstentions) / (pour + contre + abstentions + non-votants + non-votants volontaires). Le front la présentait comme « voter plutôt qu'être absent ». C'était faux, pour trois raisons :

1. **Les absents ne figurent dans aucun scrutin.** Les décomptes de l'AN ne listent que les députés qui votent ou qui sont empêchés de voter. La présence aux votes est mesurée par les vues de participation.
2. **Les non-votants sont uniquement institutionnels.** En L16 et L17, ce sont le président de l'Assemblée (`PAN`), le président de séance (`PSE`) et les membres du gouvernement (`MG`). Il n'y a aucun autre cas.
3. **Au niveau des groupes, l'open data recopie les abstentions dans `nonVotantsVolontaires`**, sur 100 % des lignes en L16 et L17. Exemple : scrutin 10307, groupe PO845425, 2 abstentions et 2 « non-votants volontaires », alors que le décompte global du scrutin indique 0. Chaque abstention était donc comptée deux fois.

Le taux reflétait surtout les abstentions et le fait d'avoir le perchoir, des présidences de séance ou des ministres.

### Définition retenue (2026-12-08) : suffrages exprimés

C'est le sens officiel de l'Assemblée : l'abstention est un vote, mais pas un suffrage exprimé.

```
taux_expression_votes = (pour + contre) / (pour + contre + abstentions)   en %, 2 décimales
```

- Les décomptes par groupe viennent de `scrutins_groupes_agregats`, délégations comprises.
- Les non-votants sont exclus et `non_votants_volontaires` n'est pas lu.
- Seuls les scrutins publics de l'Assemblée (`SPO`, `SPS`) sont pris en compte :
  - motions de censure exclues : seuls les « pour » y sont recensés, tous les groupes y paraîtraient à 100 % ;
  - Congrès exclu : les groupes du Sénat y votent aussi.
- Nouvelles colonnes : `nb_scrutins` (scrutins où au moins un membre a voté), `nb_votes`, `nb_suffrages_exprimes`, `nb_abstentions`.
- Colonnes retirées, non lues par le front : `nb_scrutins_legislature`, `taux_couverture_scrutins` (déjà fournie par `agg_groupes_stats_couverture_scrutins`), `nb_positions_participantes`, `nb_non_votants`, `total_positions`.
- Le contrat front (`groupe_id`, `legislature`, `code`, `libelle`, `taux_expression_votes`) ne change pas.

### Tests (niveau 2)

`expression.it.spec.ts` : deux groupes et cinq scrutins. Les cas couverts sont :
- des non-votants (président de séance, ministres) ;
- `non_votants_volontaires` recopiant les abstentions, comme dans l'open data ;
- un groupe sans vote ;
- un scrutin solennel ;
- une motion de censure ;
- le Congrès.

Valeurs attendues calculées à la main : GA 9 / 12 = 75 %, GB 5 / 6 = 83,33 %.

### Contrôles sur la base (niveau 3, 2026-12-08)

| Contrôle | L16 | L17 |
|---|---|---|
| votes = exprimés + abstentions ; taux dans [0, 100] et = exprimés / votes | ✔ 0 écart | ✔ 0 écart |
| doublons (groupe, législature) | ✔ 0 | ✔ 0 |
| somme des groupes = décompte global des scrutins (pour + contre, abstentions) | ✔ 0 écart | 1 634 votes d'écart (voir ci-dessous) |
| recalcul indépendant depuis les votes individuels (`votes_deputes`) | 1 groupe (GDR-NUPES : 3 exprimés et 1 abstention de plus dans le décompte que dans la liste nominative) | 1 groupe (non-inscrits, voir ci-dessous) |

**Défaut de l'open data : 12 scrutins de L17 (n° 489 à 501, décembre 2024).** Les 12 groupes y sont tous publiés avec l'identifiant `PO0`. L'import ne garde qu'un des décomptes par scrutin, et tous les votes nominatifs sont rangés sous les non-inscrits. Il manque ainsi environ 1 600 votes aux groupes de L17, soit 0,1 % de 1,49 million. Ce défaut touche aussi la cohésion et la proximité (les non-inscrits y sont exclus par le front). **Corrigé le 2026-12-28** par l'enrichissement `scrutins/enrichment/scrutins_groupes_sans_nom.sql` : chaque votant retrouve son groupe du jour (`acteurs_groupes`) et les décomptes sont refaits. Deux autres scrutins avaient un seul groupe sous `PO0` (n° 1302 et 6256, le RN). Contrôles : effectifs du n° 489 identiques à ceux publiés pour le n° 490 le même jour, voix des groupes égales au total officiel sur tous les scrutins. Les écarts `PO0` notés dans les autres fiches datent d'avant.

Résultats (taux en %) :

| L16 | taux | L17 | taux |
|---|---|---|---|
| RE | 99,44 | EPR | 98,38 |
| HOR | 98,70 | DEM | 96,45 |
| DEM | 98,41 | ECOS | 95,22 |
| LFI-NUPES | 94,82 | LFI-NFP | 95,21 |
| LR | 89,66 | DR | 93,44 |
| LIOT | 86,89 | RN | 90,85 |
| RN | 82,73 | UDDPLR | 89,28 |

Classements hors non-inscrits, comme au front. Avant la correction, EPR était 8ᵉ sur 12 en L17 (91,55 %) à cause du perchoir et des ministres ; il est maintenant 1ᵉʳ.

### Reste à faire

1. **Front :** réécrire le texte du thème. « S'exprimer » veut désormais dire voter pour ou contre, et l'abstention n'en fait plus partie. Il faut supprimer « plutôt qu'une absence » et la formule avec les non-votants. Le groupe « qui s'exprime le moins » est aussi celui qui s'abstient le plus : le récit qui oppose les deux notions est à revoir.
2. ~~**Import des scrutins :** réattribuer les groupes publiés sous `PO0` (scrutins L17 489 à 501).~~ Fait le 2026-12-28.

---
## Fiche : rémunération estimée (`mv_deputes_remuneration_jour` et sa chaîne)

Statut : ✅ validée (2026-12-08). Niveaux 1 à 4 ✔. Niveau 4 limité au barème : l'AN ne publie pas les retenues individuelles. Deux approximations sont documentées : les bornes de session (règle A) et le cumul de spéciales.

### Question

Combien un député touche-t-il en brut, indemnités spéciales comprises, et a-t-il subi la retenue de l'art. 159 du Règlement pour participation insuffisante aux scrutins ? C'est une **estimation** : les excuses ne sont pas publiées et la retenue de commission (art. 42) n'est pas calculée.

### Chaîne de calcul

```
ref_indemnites_parlementaires ─┐
mandats (ASSEMBLEE, BUREAU, COMPER, COMNL, OFFPAR) ─┤
mv_deputes_scrutins_solennels_sessions (SPS) ──────┴─> mv_deputes_remuneration_jour ─> agg_deputes_remuneration[_mensuelle|_sessions]
                                                                                    ─> agg_groupes_remuneration, agg_assemblee_remuneration[_sessions]
mv_deputes_scrutins_solennels_sessions ─> agg_assemblee_remuneration_seuil
mv_deputes_scrutins_sessions (SPO + SPS) ─> agg_deputes_remuneration_simulation ─> agg_assemblee_remuneration_simulation
```

### Sources (textes lus le 2026-12-08)

- **Règlement de l'AN, art. 159 al. 4**. Le texte retient trois points :
  - la délégation de vote, les votes sur les motions de censure et les excuses sont pris en compte ;
  - le fait d'avoir pris part, pendant une session, à moins des deux tiers des scrutins publics « en application du 3° de l'article 65, ou de l'article 65-1 » entraîne une retenue du tiers de l'indemnité de fonction pour une durée égale à celle de la session ;
  - la retenue est doublée sous la moitié.
- **Art. 65 3°** : scrutins de droit (majorité qualifiée constitutionnelle, art. 49 et 50-1 de la Constitution). **Art. 65-1** : votes solennels.
- **Art. 42 al. 3** : retenue de 25 % par absence en commission le mercredi matin, au-delà de deux par mois. Non calculée.
- **Constitution, art. 28** : la session ordinaire va du premier jour ouvrable d'octobre au dernier jour ouvrable de juin. Les sessions extraordinaires sont distinctes.
- **Fiche n° 7 de l'AN, « La situation matérielle du député »**, janvier 2026 : barème et indemnités spéciales.

### Règles et vérification de la définition (niveau 1)

| Règle de la vue | Texte | Résultat |
|---|---|---|
| Barème : base 5 931,95, résidence 3 % = 177,96, fonction 25 % de (base + résidence) = 1 527,48, depuis le 01/01/2024 | Fiche 7 | ✔ identique |
| Spéciales : Président 7 698,50, questeur 5 300,36, vice-président 1 099,79, président de commission permanente, rapporteur général (Finances, Affaires sociales) et président de l'OPECST 931,76, secrétaire du Bureau 733,19 | Fiche 7 | ✔ identique |
| Président de la commission spéciale d'apurement des comptes : 931,76 | Fiche 7 | ❌ → ✔ corrigé le 2026-12-08 (organe `COMNL` / `COMP`, 3 présidents : Dalloz L16, Chenu et Bilde L17) |
| Seuils : retenue d'⅓ sous ⅔, de ⅔ sous ½ ; pile ⅔ = pas de retenue | art. 159 « moins des deux tiers », « moins de la moitié » | ✔ |
| Délégations comptées comme participation | « compte tenu des cas où la délégation de vote a été donnée » | ✔ |
| Motions de censure (`MOC`) exclues | « compte tenu… des votes sur les motions de censure » | ✔ |
| Scrutins comptés : `SPS` seuls | art. 65 3° + 65-1 | ✔ Les votes art. 49 al. 1 et 50-1 sont codés `SPS` dans l'open data (5 en L16–L17 : déclarations du Gouvernement et la DPG Bayrou du 08/09/2025). Aucun scrutin à majorité qualifiée hors `SPS` / `SSG` / `MOC` n'a été trouvé. |
| Non-votants MG / PAN / PSE retirés du dénominateur | excuse de droit (ne peuvent pas voter) | ✔ |
| Session = 1er octobre → 30 septembre | art. 159 « pendant une session… durée égale à celle de la session » | ⚠️ approximation assumée : les sessions extraordinaires de l'été sont rattachées à la session ordinaire qui précède (règle A) |
| Retenue déduite seulement une fois la session terminée | « pour une durée égale à celle de la session » : le palier n'est connu qu'en fin de session | ✔ depuis le 2026-12-08 (règle B) |
| Cumul de deux indemnités spéciales (somme) | non précisé par la fiche 7 | ⚠️ 1 cas sur la base (OPECST + secrétaire du Bureau, 49 jours en L17) |
| Retenue art. 42 (commission), sanctions art. 73, excuses écrites | non publiés dans l'open data | hors champ, documenté dans la vue : la retenue est une estimation maximale |

### Tests (niveau 2)

`remuneration.it.spec.ts` contient 10 tests. Tous passent le 2026-12-08. Ils couvrent :

- le palier sur les seuls `SPS`, avec la motion de censure exclue et le cas pile ⅔ ;
- un mois complet au barème ;
- le questeur ;
- le président d'apurement (test ajouté le 2026-12-08) ;
- la session en cours : palier provisoire, rien de déduit (test ajouté le 2026-12-08) ;
- la retenue de ⅔ ;
- le mois partiel proratisé ;
- la synthèse par député ;
- le seuil ;
- la simulation et sa synthèse ;
- le groupe.

Pas de test direct pour `agg_assemblee_remuneration` et `agg_assemblee_remuneration_sessions` : ces deux vues sont couvertes par les invariants ci-dessous.

### Contrôles sur la base (niveau 3, 2026-12-08)

Script : `check_remu.js` (scratchpad de la session).

| Invariant | Résultat |
|---|---|
| Mois complet L17 (nov. 2026) = barème | ✔ 572 députés à 5 931,95 / 177,96 / 1 527,48 |
| Indemnité spéciale sur un mois complet, par fonction | ✔ montants de la fiche 7 |
| Retenue d'un jour entre 0 et l'indemnité de fonction du jour, égale à la fraction × l'indemnité de fonction (sessions terminées) | ✔ 0 écart |
| Session en cours : aucune retenue déduite | ✔ 0 jour |
| Fraction ⇔ taux (< ½ → ⅔ ; [½, ⅔[ → ⅓ ; sinon 0) ; participations ≤ votes possibles | ✔ 0 écart |
| Σ mensuelle = total député ; Σ sessions = retenues du député | ✔ écart ≤ 0,05 € (arrondis) |
| Σ députés = assemblée ; Σ sessions députés = assemblée sessions | ✔ |
| Σ groupes ≤ assemblée | ✔ L16 : 589 jours hors groupe, L17 : 695 (arrivée avant l'inscription à un groupe) |
| Seuil : Σ cas = cas de la législature = cas de la simulation ; écart < 0 ⇔ retenue | ✔ L16 : 1 137 cas, dont 62 retenues ; L17 : 1 178 cas, dont 16 |
| Pas de jour compté deux fois | ✔ |
| Début de mandat | ✔ l'AN date la prise de fonction au lendemain de l'élection (L17 : 08/07/2024, ou 01/07 pour les élus du 1er tour) |

Retenues L17, sessions terminées :

- 2024-2025 : 30 SPS, 12 retenues dont 4 de ⅔ ;
- 2025-2026 : 42 SPS, 8 retenues dont 1 de ⅔.

Session en cours 2026-2027 : 7 SPS, 117 paliers provisoires dont 19 de ⅔, rien de déduit (règle B).

### Recoupement (niveau 4, 2026-12-08)

- Barème et indemnités spéciales : identiques au centime à la fiche n° 7 de l'AN (janvier 2026).
- Décomptes de scrutins (base des retenues) : déjà recoupés avec le site de l'AN dans la fiche présence (scrutins 3709 et 10363).
- Retenues individuelles : l'AN ne les publie pas, aucun recoupement possible. Le chiffre reste une estimation maximale.

### Règles retenues (2026-12-08)

- **A. Bornes de session : approximation gardée et documentée.** Une session va du 1er octobre au 30 septembre. Les sessions extraordinaires de l'été sont rattachées à la session ordinaire qui précède. Exemple : la DPG du 08/09/2025 compte dans la session 2024-2025.
  - Au sens strict, chaque session extraordinaire est une session distincte, avec son propre seuil.
  - Leurs bornes (décrets de convocation) ne sont pas dans l'open data.
  - L'approximation est écrite dans l'en-tête de `mv_deputes_scrutins_solennels_sessions`.
- **B. Retenue déduite seulement en fin de session.** Pendant la session, le palier est calculé (`fraction_retenue`, avec `session_en_cours = true`) mais rien n'est déduit :
  - `retenue_scrutins` vaut 0 dans `mv_deputes_remuneration_jour` et dans les vues qui en dépendent ;
  - `sessions_avec_retenue` et `nb_deputes_avec_retenue[_simulee]` ne comptent que les sessions terminées ;
  - `retenue_simulee` vaut 0 sur la session en cours.

  Le 2026-12-08, sur la session 2026-2027 (7 SPS), 117 paliers provisoires, dont 19 de ⅔, et 0 € déduit. Test : « session en cours » dans `remuneration.it.spec.ts`. Invariant : aucune retenue déduite sur la session en cours.

---

## Fiche : participation aux votes (`agg_deputes_stats_votes` et vues de groupe)

Statut : ✅ validée le 2026-12-08 (fidélité ajoutée le 2026-12-26, fiche « fidélité au groupe »), les 5 vues portent l'en-tête `OK VALIDE`. Niveaux 1, 2 et 3 ✔ ; niveau 4 par les décomptes de scrutins.

Vues : `agg_deputes_stats_votes`, `agg_groupes_stats_participation_legislature`, `agg_groupes_stats_participation_mensuelle`, `agg_groupes_stats_votes_bilan`, `agg_assemblee_stats_participation_legislature`.

### Question

« Sur les scrutins publics auxquels ce député (ce groupe) pouvait prendre part, quelle part a-t-il votée ? » Contrairement à la présence, l'unité est le scrutin, et le vote par délégation compte : il exprime la position du député.

### Définitions et formule

- **Scrutin attendu** : scrutin public tenu pendant le mandat de député (mandat `ASSEMBLEE`), hors motion de censure (`MOC`), hors jours de fonctions ministérielles, et dont le député n'est pas non-votant statutaire.
- **Scrutin participé** : position pour, contre ou abstention, personnelle ou par délégation.

```
taux_participation (député)        = participés / attendus
taux_participation_legislature (groupe) = Σ participés / Σ attendus des membres (ratio des sommes)
taux_participation_moyen_deputes (groupe, mois) = moyenne des taux individuels du mois
taux_participation_moyen_assemblee = moyenne non pondérée des taux des groupes
```

Le bilan (`agg_groupes_stats_votes_bilan`) compte, pour les membres du groupe à la date du scrutin, les positions pour / contre / abstention / non-votant et les absents (scrutins attendus sans ligne de vote).

### Règles retenues (2026-12-08)

1. **Les motions de censure sont exclues** du numérateur et du dénominateur. Seuls les « pour » sont recensés (art. 49, al. 2 de la Constitution) : ne pas voter une censure est un choix, pas une absence. Même règle que la présence (règle 12) et la rémunération.
2. **Les non-votants statutaires sortent du dénominateur** : causes `MG` (membre du Gouvernement), `PAN` (Présidente de l'Assemblée), `PSE` (président de séance). Le député ne pouvait pas voter.
3. **Un ministre n'est pas attendu pendant ses fonctions** : les scrutins compris dans un mandat `GOUVERNEMENT` commencé pendant le mandat de député (jusqu'à la fin du mandat de député s'il n'a pas de date de fin) ne sont pas attendus. Il redevient attendu ensuite. Même fenêtre que la présence (règle 6 révisée).
4. **Groupe à la date du scrutin** : le député est rattaché au groupe dont il est membre ce jour-là (`acteurs_groupes`). En cas de changement de groupe le jour même, seul le groupe le plus récent compte.
5. **Un vote compte quel que soit le groupe sous lequel il est publié.** `votes_deputes.groupe_id` vient du scrutin, pas de l'appartenance : la jointure se fait par (scrutin, député). Effet : le groupe SOC en L16, dont les votes étaient publiés sous un autre code de groupe, passe de 8,60 % à 18,43 %.
6. **Délégations comptées comme participation**, comme l'art. 159 du Règlement.
7. **Moyenne Assemblée non pondérée** (décision du 2026-12-08) : chaque groupe pèse autant, quelle que soit sa taille. C'est écrit dans l'en-tête de `agg_assemblee_stats_participation_legislature`.

### Correction en amont : `acteurs_groupes` (enrichissement)

Un président de groupe a deux mandats `GP` le même jour : « Président » (clos à la fin de la présidence) et « Membre » (en cours). Le tri `date_fin NULLS LAST` retenait le mandat de président, et le député perdait son groupe à la fin de sa présidence. Cinq cas : Bergé et Bayou (L16), Le Pen, Christophe et Lenormand (L17). Le tri est maintenant `date_fin DESC NULLS FIRST`. Les 20 vues qui lisent `acteurs_groupes` (et leurs dépendantes) ont été recréées. Test : `acteursGroupes.it.spec.ts`.

### Tests (niveau 2)

- `stats-votes.it.spec.ts` : ministre quelques jours, motion de censure, vote hors mandat.
- `participation.it.spec.ts` : taux de groupe (législature et mois) et moyenne Assemblée, valeurs calculées à la main.
- `votes-bilan.it.spec.ts` : bilan avec ministre, motion de censure et non-votant.
- `presence.it.spec.ts` : la même fenêtre ministre et les statutaires côté présence.
- `acteursGroupes.it.spec.ts` : président de groupe gardant son groupe après la présidence.

### Contrôles sur la base (niveau 3, 2026-12-08)

Base locale, L16 et L17, après recréation des vues.

| Contrôle | Résultat |
|---|---|
| présence ↔ votes, par député : même dénominateur et mêmes votes (personnels + délégations) | ✔ 0 écart (617 députés L16, 656 L17) |
| groupes (législature) = somme des députés, éligibles et participés | ✔ 0 écart (L16 2 339 765 / 594 264 ; L17 5 927 122 / 1 489 729) |
| bilan : absents = attendus sans vote, sommés sur les députés | ✔ 0 écart |
| bilan : positions = lignes de vote hors censure | ✔ 0 écart |
| taux dans [0, 100], défini dès qu'un scrutin est attendu (3 vues) | ✔ 0 écart |
| député attendu sans groupe à la date du scrutin | ✔ 0 |

Effet des règles sur les groupes (ratio des sommes, écart ≥ 0,3 point) :

| Lég. | Groupe | avant | après |
|---|---|---|---|
| L16 | SOC | 8,60 | 18,43 |
| L16 | RE | 30,74 | 31,13 |
| L16 | HOR | 24,57 | 24,97 |
| L16 | DEM | 27,22 | 27,63 |
| L16 | LFI-NUPES | 25,45 | 25,09 |
| L16 | ECOLO-NUPES | 23,14 | 22,74 |
| L16 | GDR-NUPES | 12,96 | 12,58 |
| L17 | EPR | 21,58 | 22,05 |

Bilan L17 : `nb_scrutins` 10 363 → 10 340 (motions de censure retirées).

### Recoupement (niveau 4, 2026-12-08)

Les décomptes de scrutins (base de tous les taux) sont ceux recoupés avec le site de l'AN dans la fiche présence (scrutins 3709 et 10363). L'AN ne publie pas de taux de participation par député ou par groupe : pas d'autre recoupement officiel possible.

---

## Fiche : fidélité au groupe et votes rebelles (`mv_scrutins_groupes_positions`, `agg_deputes_stats_votes`)

Statut : ✅ validée le 2026-12-26. Niveaux 1, 2 et 3 ✔. Niveau 4 : l'AN ne publie pas de fidélité par député.

### Question

« Quand ce député vote, vote-t-il comme son groupe ? » Lue par la fiche député (fidélité, votes rebelles), l'accueil (tendances récentes), la fiche scrutin et les votes récents (vote rebelle), et les badges « Fidèle au groupe » et « Frondeur ».

### Ce qui était faux

La fidélité lisait la position publiée (`scrutins_groupes.position_majoritaire`), écartée partout ailleurs (voir fiche proximité), et comptait censures, Congrès et non-inscrits. Les badges, eux, recalculaient : sur la même fiche, 150 députés de L17 avaient au moins 5 points d'écart entre les deux.

### Définitions et formule

- **Position du groupe** : la plus fréquente parmi pour, contre et abstentions, d'après `scrutins_groupes_agregats` (délégations comprises). Elle est calculée une seule fois, dans `mv_scrutins_groupes_positions`.
- **Vote comparable** : vote exprimé, sur un scrutin `SPO` ou `SPS`, dans un groupe d'au moins 5 votants, sans égalité, hors non-inscrits (mêmes règles que la cohésion ; égalité traitée comme la proximité).

```
total_rebel   = #{votes comparables différents de la position du groupe}
taux_fidelite = #{votes comparables identiques} / #{votes comparables}
```

Un député sans vote comparable (non-inscrit) a un taux vide.

La fiche scrutin affiche la position de tout groupe ayant voté, mais ne signale un vote rebelle que s'il est comparable.

### Tests (niveau 2)

`stats-votes.it.spec.ts` : position publiée volontairement fausse, groupe de 4 votants, égalité, motion de censure, non-inscrit, pour la fidélité et les tendances récentes.

### Contrôles sur la base (niveau 3, 2026-12-26)

| Contrôle | Résultat |
|---|---|
| positions : doublons (scrutin, groupe) ; référence sous 5 votants ou différente de la position | ✔ 0 / 0 (169 399 lignes) |
| recalcul indépendant depuis les votes individuels (`votes_deputes`), L16 (617 députés) et L17 (656) | ✔ 0 écart |
| taux dans [0, 100], rebelles ≤ votes | ✔ 0 écart |
| participation inchangée par député | ✔ 0 écart |
| badge « Fidèle » contre fidélité affichée | L16 : 0 écart au-delà de 0,2 point ; L17 : 21 sur 568, au plus 0,8 (le badge s'arrête au dernier mois terminé) |

Effet :

| | avant | après |
|---|---|---|
| votes rebelles L16 | 14 450 | 12 084 |
| votes rebelles L17 | 100 991 | 44 216 |
| députés L17 dont la fidélité bouge d'au moins 5 points | | 183 (jusqu'à 50) |

### Classements des badges (députés), 2026-12-26

`pillar`, `orator` et `heckler` étaient obtenus dès une fin de mois passée dans le top 10 %. Ils ne se jugent plus que sur la place finale d'une législature terminée, comme les badges de groupes. Obtentions : Pilier 232 → 62, Tribun 153 → 60, Interpellateur 93 → 56. Le reste de la vue reste à valider.

---

## Fiche : badges (`agg_deputes_badges`, `agg_groupes_badges`)

Statut : ✅ validées le 2026-12-26. Niveaux 1, 2 et 3 ✔. Niveau 4 : sans objet, ce sont des distinctions propres à Deputedex.

### Question

« Ce député (ce groupe) a-t-il mérité ce badge, depuis quand, et où en est-il ? » Lues par la fiche député et la fiche groupe. Les seuils sont dans `ref_deputes_badges` et `ref_groupes_badges`, les formules dans l'en-tête de chaque vue.

### Règles retenues (2026-12-26)

1. **Un compteur** s'obtient à la N-ième occurrence, toutes législatures couvertes cumulées.
2. **Un taux ou un classement** ne se juge que sur la valeur finale d'une législature terminée. Un badge n'est donc pas obtenu sur la législature en cours, même si la valeur affichée dépasse déjà le seuil. Un député parti avant la fin est jugé sur ses dernières valeurs.
3. **Rapporteur** : au fond (rapporteur ou rapporteur général) d'un texte promulgué. Les avis et les rapports spéciaux du budget ne comptent pas. « Rouage » garde tous les rapporteurs.
4. **Vétéran** reste à 3 législatures : impossible avec L16 et L17 seules, il le deviendra avec l'import de la L15 puis de la L18.
5. **Classements Tribun et Interpellateur** : les députés à zéro ne font pas partie de la population classée. En L16, les inclure donnerait 60 « Interpellateur » au lieu de 56 ; « Tribun » ne change pas.

### Tests (niveau 2)

`badges.it.spec.ts`, `badges-groupes.it.spec.ts` et `badges-activite.it.spec.ts` : les badges de député et de groupe, avec les cas « atteint en cours de route mais pas à la fin » et « rapporteur pour avis ».

### Contrôles sur la base (niveau 3, 2026-12-26)

| Contrôle | Résultat |
|---|---|
| date d'obtention ⇔ au moins une obtention ; historique = nombre d'obtentions ; aucune date future | ✔ 0 écart (2 vues) |
| taux et places dans [0, 100] | ✔ 0 écart |
| recalcul indépendant : Frondeur, Plume, Voix décisive, Noctambule, Vétéran, Atelier d'amendements | ✔ 0 écart |
| recalcul indépendant : Rapporteur | ✔ 9 écarts, tous des textes promulgués avant la première législature couverte |
| taux final de Pilier (L16) = participation de la fiche député | ✔ 0 écart (617 députés) |
| taux obtenus en L16 dont la valeur finale est sous le seuil | ✔ 0 |

Effet des règles du jour (obtentions) : Fidèle au groupe 372 → 188, Rapporteur 399 → 245. Côté groupes, « Bâtisseur de coalitions » n'est plus obtenu par aucun groupe : il ne l'était qu'en L17, en cours.

---

## Fiche : questions au Gouvernement (les 7 vues `agg_*_questions*`)

Statut : ✅ validées le 2026-12-26. Niveaux 1 à 4 ✔.

### Question

« Combien de questions un député, un groupe, l'Assemblée ont-ils posées, sur quels thèmes, à quels ministères, et en combien de temps le Gouvernement répond-il ? » Trois types : au Gouvernement (QG), orales sans débat (QOSD), écrites (QE). Les formules sont dans l'en-tête de chaque vue.

### Règles retenues

1. **Toutes les questions comptent**, quelle que soit leur clôture (retrait, fin de mandat…).
2. **Groupe** : celui que la source attache à la question, comme le site de l'Assemblée.
3. **Question datée d'après la fin du mandat** (2026-12-26) : on garde « non inscrit ». 281 questions écrites (162 auteurs) portent la date du 11 juin 2024, deux jours après la dissolution, et la source comme la page officielle les classent ainsi. Les non inscrits de la L16 affichent donc 588 questions et 174 auteurs, dont 292 questions (11 auteurs) posées par des non inscrits datés comme tels. Réattribuer ces 281 questions au dernier groupe de leurs auteurs a été écarté : on ne s'écarte pas de la source officielle.
4. **Un groupe qui change de sigle** compte sous chacun de ses sigles (SOC-NUPES puis SOC en L16, UDR puis UDDPLR en L17), comme dans les autres vues de groupes.
5. **Ministère** : son intitulé, à la casse et aux espaces près (« Ville et Logement » et « Ville et logement » n'en font qu'un), sous la graphie la plus fréquente.
6. **Délais de réponse** : questions écrites seulement, et attentes mesurées à la dernière date connue des questions, pas au jour du calcul.

### Limites connues

- La source ne date pas le dépôt des QG : leur date est celle de la réponse en séance.
- 28 QG n'ont pas de rubrique : elles comptent dans les totaux, pas dans les thèmes.
- Les non inscrits de la L16 sont gonflés par la règle 3 : leur nombre d'auteurs (174) n'est pas un effectif.

### Tests (niveau 2)

`questions.it.spec.ts`.

### Contrôles sur la base (niveau 3, 2026-12-26)

| Contrôle | Résultat |
|---|---|
| somme des vues députés, groupes et Assemblée = table (44 512 questions, aucune sans auteur) | ✔ |
| numérotation de l'Assemblée continue par législature et par type | ✔ 1 numéro absent (QOSD L16) |
| aucun doublon, aucune réponse antérieure à sa question | ✔ |
| écrites = répondues + en attente + closes ; répondues = somme des tranches de délai | ✔ |
| questions écrites par ministère = total des écrites ; taux dans [0, 100] ; aucun délai négatif | ✔ |

### Recoupement (niveau 4, 2026-12-26)

Sur `questions.assemblee-nationale.fr`, auteur et groupe identiques pour 16-1QE, 16-18710QE, 17-1QE, 17-10000QE, 16-1QG et 17-1QOSD ; 16-18711QE, après la dernière question écrite de la L16 en base, n'existe pas.

---

## Fiche : débats en séance (`agg_debats`, `agg_deputes_debats`, `agg_debats_orateurs`, `agg_debats_camps`)

Statut : ✅ validées le 2026-12-26. Niveaux 1 à 4 ✔, le niveau 4 sur un débat.

### Question

« De quoi a-t-on débattu en séance, qui a pris la parole, et combien chaque groupe et le Gouvernement ont-ils parlé ? » Lues par la liste et la page des débats, la fiche député et le thème « Les prises de parole en séance » des chiffres clés.

### Définitions

- **Débat** : un point de l'ordre du jour d'une séance.
- **Paragraphe** : un bloc de parole de la source, retours à la ligne compris. Hors interruptions et présidence de séance. C'est la colonne `prises_de_parole` d'`agg_debats` et d'`agg_deputes_debats`, affichée « paragraphes » par le front.
- **Prise de parole** (`agg_debats_orateurs`, `agg_debats_camps`) : les paragraphes qui se suivent d'un même orateur, dans le même chapitre d'un débat.
- **Mot** : hors didascalies et ponctuation isolée. Pas de temps de parole, l'Assemblée ne le publie pas.

### Règles retenues (2026-12-26)

1. **Gouvernement** : la qualité imprimée au compte rendu, valable pour toute la séance. Les dates des mandats ministériels ne sont pas utilisées : sans date de fin, elles classeraient d'anciens ministres au Gouvernement après leur retour sur les bancs (199 paragraphes en L17).
2. **Groupe à la date de la séance**, comme la participation aux votes. Un groupe qui change de sigle compte sous chacun de ses sigles, un député qui change de groupe a une ligne par camp. Auparavant : le dernier groupe de la législature.
3. **Sans groupe ce jour-là** : « autres » (29 paragraphes sur les deux législatures).
4. **Une séance d'une autre législature** n'est comptée que dans la sienne, et seulement si celle-ci est importée. L'archive 16 contient la séance du 1er février 2021 (législature 15) : elle sort de la L16 et rejoindra la L15 à son import.

### Limites connues

- La source donne la qualité « ministre » à M. Pascal Lavergne, rapporteur, le 24/05/2024 : 69 paragraphes classés au Gouvernement.
- Le nombre de paragraphes ne mesure pas la longueur d'une intervention : un bloc peut compter des dizaines de lignes.

### Tests (niveau 2)

`debats.it.spec.ts` : découpage par point de l'ordre du jour, interruptions et présidence exclues, prises de parole et mots par camp et par périmètre, changement de groupe après la séance, séance d'une autre législature.

### Contrôles sur la base (niveau 3, 2026-12-26)

| Contrôle | Résultat |
|---|---|
| un paragraphe dans un seul débat ; orateurs ≤ paragraphes | ✔ 0 écart |
| `agg_deputes_debats` = paragraphes d'`agg_debats`, par député et par débat | ✔ 0 écart |
| `agg_debats_camps` = somme d'`agg_debats_orateurs` | ✔ 0 écart |
| prises de parole et mots : débats = séances = types = législature, par orateur et camp | ✔ 0 écart |
| prises de parole ≤ paragraphes, par débat ; aucun débat sans statistiques | ✔ 0 écart |
| camp = « gouvernement », « autres » ou un groupe de la législature | ✔ 0 écart |

Effet des règles 2 et 4 : la L16 passe de 961 à 960 débats (133 505 à 133 404 paragraphes), la L17 est inchangée. SOC-NUPES réapparaît (641 502 mots, SOC passe de 1 022 957 à 378 429) et UDR passe de 12 204 à 214 709 mots (UDDPLR de 482 527 à 280 022).

### Recoupement (niveau 4, 2026-12-26)

Deuxième séance du 30/04/2026, débat sur l'accord avec le Canada (`CRSANR5L17S2026O1N217-3`), comparé à la page du compte rendu sur assemblee-nationale.fr : mêmes orateurs, dans le même ordre, avec les mêmes groupes et la même qualité ministérielle. En comptant les retours à la ligne, 11 passages sur 12 ont le nombre de paragraphes lu sur la page ; le 12e en a 20 en base contre 18 comptés.
