-- ============================================================
-- Relier un point de compte rendu à l'amendement discuté
--
-- Les débats donnent un numéro d'amendement, pas son identifiant. Un point
-- porte sur un amendement, ou sur le sous-amendement cité. Son numéro est
-- croisé avec les amendements examinés en séance ce jour-là, ou le
-- lendemain pour une séance de nuit.
--
-- Deux textes débattus le même jour peuvent partager un numéro : le lien
-- va alors à l'amendement dont l'auteur parle dans le point, et le point
-- reste sans lien si cela ne suffit pas. Un numéro trouvé dans le seul autre
-- texte du jour est écarté : c'est l'unique lien du débat vers ce texte.
-- ============================================================
BEGIN;

DELETE FROM debats_points_amendements;

WITH numeros_cites AS MATERIALIZED (
    -- Un point « 41 et 193 » porte sur deux amendements.
    SELECT DISTINCT i.point_id,
           -- Une archive peut contenir une séance d'une autre législature.
           COALESCE(substring(cr.seance_uid FROM '^RUANR5L([0-9]+)')::int, cr.legislature) AS legislature,
           cr.date_seance::date AS jour, m.numero[1] AS numero
    FROM debats_interventions i
             JOIN debats_comptes_rendus cr ON cr.uid = i.compte_rendu_uid
             CROSS JOIN LATERAL regexp_matches(COALESCE(NULLIF(i.sous_amendement, ''), i.amendement), '([0-9]+)', 'g') AS m(numero)
    WHERE i.point_id IS NOT NULL
      AND i.amendement <> ''
),
examines AS MATERIALIZED (
    SELECT a.uid, a.legislature::int AS legislature, a.acteur_uid,
           (a.date_sort AT TIME ZONE 'Europe/Paris')::date AS jour,
           (regexp_match(a.numero_long, '([0-9]+)'))[1]    AS numero
    FROM amendements a
    WHERE a.organe_examen = 'AN'
      AND a.date_sort IS NOT NULL
),
candidats AS MATERIALIZED (
    SELECT n.point_id, n.numero, e.uid,
           COUNT(*) OVER (PARTITION BY n.point_id, n.numero) AS nb,
           EXISTS (SELECT 1 FROM debats_interventions p
                   WHERE p.point_id = n.point_id AND p.acteur_uid = e.acteur_uid) AS auteur_parle
    FROM numeros_cites n
             JOIN examines e
                  ON e.legislature = n.legislature
                      AND e.numero = n.numero
                      AND e.jour BETWEEN n.jour AND n.jour + 1
)
INSERT INTO debats_points_amendements (point_id, amendement_uid)
SELECT point_id, MIN(uid)
FROM candidats
WHERE nb = 1 OR auteur_parle
GROUP BY point_id, numero
HAVING COUNT(*) = 1
ON CONFLICT DO NOTHING;

WITH textes AS (
    SELECT p.compte_rendu_uid, p.valeur_pts_odj, a.texte_leg_ref, COUNT(*) AS nb, MIN(l.point_id) AS point_id,
           MAX(COUNT(*)) OVER (PARTITION BY p.compte_rendu_uid, p.valeur_pts_odj) AS nb_max
    FROM debats_points_amendements l
             JOIN debats_points p ON p.id = l.point_id
             JOIN amendements a ON a.uid = l.amendement_uid
    WHERE p.valeur_pts_odj IS NOT NULL
    GROUP BY p.compte_rendu_uid, p.valeur_pts_odj, a.texte_leg_ref
)
DELETE FROM debats_points_amendements l
USING textes t, amendements a
WHERE t.nb = 1
  AND t.nb_max > 1
  AND l.point_id = t.point_id
  AND a.uid = l.amendement_uid
  AND a.texte_leg_ref = t.texte_leg_ref;

COMMIT;
