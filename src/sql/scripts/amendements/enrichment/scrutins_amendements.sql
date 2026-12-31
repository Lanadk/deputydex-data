-- ============================================================
-- Relier un scrutin à l'amendement mis aux voix
--
-- La source ne donne pas ce lien. Le titre du scrutin cite le numéro et
-- l'auteur (« l'amendement n° 313 de Mme Mélin à l'article 14… ») : ils
-- sont croisés avec les amendements examinés en séance ce jour-là, ou le
-- lendemain pour une séance de nuit. Le numéro seul ne suffit pas : deux
-- textes débattus le même jour ont chacun leur amendement n° 1.
--
-- Un scrutin qui trouve plusieurs amendements reste sans lien. Pour « et
-- les amendements identiques suivants », seul l'amendement cité est relié.
-- ============================================================
BEGIN;

DELETE FROM scrutins_amendements;

WITH scrutins_cites AS MATERIALIZED (
    SELECT s.uid, s.legislature::int AS legislature, s.date_scrutin, lower(s.titre) AS titre,
           -- [^0-9] : sans quantificateur paresseux, qui ne garderait que le premier chiffre.
           (regexp_match(s.titre, 'amend[^0-9]{0,30} n[^0-9a-z]{0,3}([0-9]+)', 'i'))[1] AS numero
    FROM scrutins s
    WHERE s.titre ~* 'amend'
),
examines AS MATERIALIZED (
    SELECT a.uid, a.legislature::int AS legislature, a.type_auteur, lower(ac.nom) AS nom,
           (a.date_sort AT TIME ZONE 'Europe/Paris')::date AS jour,
           (regexp_match(a.numero_long, '([0-9]+)'))[1]    AS numero
    FROM amendements a
             LEFT JOIN acteurs ac ON ac.uid = a.acteur_uid
    WHERE a.organe_examen = 'AN'
      AND a.date_sort IS NOT NULL
)
INSERT INTO scrutins_amendements (scrutin_uid, amendement_uid)
SELECT s.uid, MIN(e.uid)
FROM scrutins_cites s
         JOIN examines e
              ON e.legislature = s.legislature
                  AND e.numero = s.numero
                  AND e.jour BETWEEN s.date_scrutin AND s.date_scrutin + 1
WHERE strpos(s.titre, e.nom) > 0
   OR (e.type_auteur = 'Gouvernement' AND s.titre LIKE '%du gouvernement%')
   OR (e.type_auteur = 'Rapporteur' AND s.titre ~ 'commission|rapporteur')
GROUP BY s.uid
HAVING COUNT(*) = 1;

COMMIT;
