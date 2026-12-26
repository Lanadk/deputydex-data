# Mode opératoire : balises SQL des pages Méthodologie

Les pages Méthodologie du site (`deputydex`) affichent les fichiers de `src/sql/scripts/` et **surlignent les lignes de chaque étape du calcul**. Ces lignes sont désignées par des balises. Une balise retirée, renommée ou mal écrite ne casse aucun calcul : **le surlignage disparaît sans bruit** sur le site.

## Écrire une balise

```sql
-- [etape:jours-attendus]
... les lignes du calcul ...
-- [/etape:jours-attendus]
```

- La balise est **seule sur sa ligne** : rien avant (hors retrait), rien après.
- Le nom : minuscules sans accent, chiffres et tirets.
- Chaque nom est **ouvert une fois et fermé une fois** par fichier.
- Au moins une ligne entre les deux.

Les lignes de balise sont ignorées par l'empreinte des vues (`viewFingerprint.ts`) : en ajouter ou en déplacer ne recrée aucune vue matérialisée. Une balise mal écrite, elle, compte dans l'empreinte.

## Quand vous modifiez un SQL balisé

1. Les balises entourent-elles toujours **tout** le code qui fait l'étape, et rien d'autre ? Une ligne ajoutée juste après la balise fermante n'est pas surlignée.
2. Une règle de calcul a-t-elle changé ? Le site la décrit en toutes lettres : mettez à jour l'explication et les règles dans `deputydex` (`app/(ui)/components/methodologie/`).
3. Ne renommez ni ne déplacez le fichier sans mettre à jour `app/domains/datasets/calcul-sql.ts` dans `deputydex`.

## Ajouter un passage

1. Poser les deux balises dans le fichier.
2. Ajouter le nom à la liste `PASSAGES` de `src/sql/balisesEtape.spec.ts`.
3. Côté `deputydex`, référencer le fichier et le passage dans l'explication du graphique (mode opératoire : `docs/11.BALISES-METHODOLOGIE.md`).

## Vérifier

```bash
npx jest balisesEtape viewFingerprint
```

Le test garantit que chaque passage de la liste est ouvert puis fermé. Il ne sait pas si les balises entourent les bonnes lignes : cela se vérifie sur la page du site.

## Ordre de fusion

Le site en ligne lit le SQL sur `master`. **Fusionnez ce dépôt avant `deputydex`** quand le site annonce un nouveau passage.
