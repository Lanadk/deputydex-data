-- ============================================================
-- Rendre leur nom aux groupes publiés sous l'identifiant PO0

-- Sur quelques scrutins (L17 : n° 489 à 501 sauf 490, 1302, 6256),
-- l'open data publie un ou plusieurs groupes sous l'identifiant
-- technique PO0. L'import n'en garde qu'un, et tous leurs votants
-- passent pour des non-inscrits.
--
-- Chaque votant retrouve ici le groupe dont il est membre le jour du
-- scrutin (acteurs_groupes, à enrichir avant ce script), puis les
-- décomptes des groupes manquants sont refaits depuis les votes.
--
-- L'import remet à chaque passage les lignes PO0 de scrutins_groupes et
-- scrutins_groupes_agregats : le script part donc de ces lignes, et les
-- votes déjà réattribués suffisent à refaire les décomptes. Le row_hash
-- des votes reste celui de la source : l'import ne les réécrit que si la
-- source change.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tmp_scrutins_sans_nom ON COMMIT DROP AS
SELECT s.uid, s.date_scrutin, s.legislature::int AS legislature, sg.legislature_snapshot
FROM scrutins_groupes sg
         JOIN scrutins s ON s.uid = sg.scrutin_uid
WHERE sg.groupe_id = 'PO0';

-- Un seul groupe par député et par jour : le plus récent.
CREATE TEMP TABLE tmp_membres_du_jour ON COMMIT DROP AS
SELECT DISTINCT ON (t.uid, ag.acteur_uid)
    t.uid AS scrutin_uid,
    ag.acteur_uid,
    ag.groupe_id
FROM tmp_scrutins_sans_nom t
         JOIN acteurs_groupes ag
              ON ag.groupe_legislature = t.legislature
                  AND ag.date_debut <= t.date_scrutin
                  AND (ag.date_fin IS NULL OR ag.date_fin >= t.date_scrutin)
ORDER BY t.uid, ag.acteur_uid, ag.date_debut DESC, ag.date_fin DESC NULLS FIRST, ag.groupe_id;

UPDATE votes_deputes v
SET groupe_id = m.groupe_id
FROM tmp_membres_du_jour m
WHERE v.scrutin_uid = m.scrutin_uid
  AND v.depute_id = m.acteur_uid
  AND v.groupe_id = 'PO0';

-- Position publiée inconnue : NULL.
INSERT INTO scrutins_groupes (scrutin_uid, groupe_id, groupe_legislature, nombre_membres,
                              position_majoritaire, row_hash, legislature_snapshot)
SELECT t.uid, m.groupe_id, t.legislature, COUNT(*), NULL,
       md5('sans-nom|groupe|' || t.uid || '|' || m.groupe_id), t.legislature_snapshot
FROM tmp_scrutins_sans_nom t
         JOIN tmp_membres_du_jour m ON m.scrutin_uid = t.uid
GROUP BY t.uid, m.groupe_id, t.legislature, t.legislature_snapshot
ON CONFLICT (scrutin_uid, groupe_id) DO NOTHING;

INSERT INTO scrutins_groupes_agregats (scrutin_uid, groupe_id, groupe_legislature, pour, contre, abstentions,
                                       non_votants, non_votants_volontaires, row_hash, legislature_snapshot)
SELECT t.uid, sg.groupe_id, t.legislature,
       COUNT(*) FILTER (WHERE v.position = 'pour'),
       COUNT(*) FILTER (WHERE v.position = 'contre'),
       COUNT(*) FILTER (WHERE v.position = 'abstention'),
       COUNT(*) FILTER (WHERE v.position = 'non_votant'),
       0,
       md5('sans-nom|agregat|' || t.uid || '|' || sg.groupe_id), t.legislature_snapshot
FROM tmp_scrutins_sans_nom t
         JOIN scrutins_groupes sg ON sg.scrutin_uid = t.uid AND sg.groupe_id <> 'PO0'
         LEFT JOIN votes_deputes v ON v.scrutin_uid = sg.scrutin_uid AND v.groupe_id = sg.groupe_id
GROUP BY t.uid, sg.groupe_id, t.legislature, t.legislature_snapshot
ON CONFLICT (scrutin_uid, groupe_id) DO NOTHING;

-- PO0 ne reste que s'il porte encore un votant sans groupe connu.
DELETE FROM scrutins_groupes_agregats a
WHERE a.groupe_id = 'PO0'
  AND a.scrutin_uid IN (SELECT uid FROM tmp_scrutins_sans_nom)
  AND NOT EXISTS (SELECT 1 FROM votes_deputes v WHERE v.scrutin_uid = a.scrutin_uid AND v.groupe_id = 'PO0');

DELETE FROM scrutins_groupes g
WHERE g.groupe_id = 'PO0'
  AND g.scrutin_uid IN (SELECT uid FROM tmp_scrutins_sans_nom)
  AND NOT EXISTS (SELECT 1 FROM votes_deputes v WHERE v.scrutin_uid = g.scrutin_uid AND v.groupe_id = 'PO0');

COMMIT;