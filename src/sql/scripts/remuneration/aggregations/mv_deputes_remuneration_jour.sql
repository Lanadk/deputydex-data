-- OK VALIDE (2026-12-08, fixtures remuneration.it.spec.ts + invariants sur la base + barème fiche n° 7 AN, voir aggregat/VALIDATION.md)
-- ============================================================
-- VIEW : mv_deputes_remuneration_jour
-- ============================================================
-- Rémunération brute ESTIMÉE de chaque député, jour par jour de mandat : la
-- brique des vues agg_*_remuneration*. Montants journaliers = montant mensuel
-- du barème ÷ nombre de jours du mois (un mois complet de mandat redonne le
-- montant mensuel ; un mois partiel est proratisé).
--
-- Règles :
--   - Jours de mandat : mandat ASSEMBLEE, prise de fonction → fin de mandat,
--     bornés à aujourd'hui (un député devenu ministre n'a plus de mandat).
--   - Indemnités de base, de résidence et de fonction : barème
--     ref_indemnites_parlementaires en vigueur ce jour-là.
--   - Indemnités spéciales : fonctions tenues ce jour-là (table mandats) —
--     Bureau (Président, questeurs, vice-présidents, secrétaires ; pas les
--     fonctions « d'âge » de la séance d'installation), présidents de
--     commission permanente, rapporteurs généraux des commissions des finances
--     et des affaires sociales, président de la commission spéciale chargée de
--     vérifier et d'apurer les comptes (même montant qu'un président de
--     commission), président de l'OPECST (fiche n° 7 de l'AN). Une même
--     fonction comptée une fois par jour.
--   - Retenue (art. 159) : fraction de mv_deputes_scrutins_solennels_sessions
--     appliquée à l'indemnité de fonction de chaque jour de la session, une
--     fois la session terminée seulement (décision du 2026-12-08) : en cours
--     de session, le palier n'est que provisoire (quelques scrutins suffisent
--     à le franchir) et n'est pas déduit.
--   - fonctions : composantes du barème des fonctions tenues ce jour-là
--     (ex. {questeur}), vide sans fonction rémunérée.
--   - Groupe : groupe parlementaire du député ce jour-là (le plus récent en cas
--     de changement le jour même), NULL hors groupe.
--   - Non compris : frais de mandat, crédit collaborateurs (pas du salaire),
--     plafonnement des indemnités de mandats locaux (non versées par l'AN),
--     retenues en commission (art. 42, non retenues dans l'estimation).
-- ============================================================

CREATE MATERIALIZED VIEW IF NOT EXISTS mv_deputes_remuneration_jour AS
-- [etape:jours-de-mandat]
WITH mandat_jours AS (
    SELECT DISTINCT m.acteur_uid  AS depute_uid,
                    m.legislature,
                    j::date       AS jour
    FROM mandats m
             CROSS JOIN LATERAL generate_series(
            COALESCE(m.mandature_date_prise_fonction, m.date_debut),
            LEAST(COALESCE(m.date_fin, CURRENT_DATE), CURRENT_DATE),
            INTERVAL '1 day') j
    WHERE m.type_organe = 'ASSEMBLEE'
      AND m.legislature IS NOT NULL
),
-- [/etape:jours-de-mandat]
     jours AS (
         SELECT mj.*,
                EXTRACT(DAY FROM (date_trunc('month', mj.jour) + INTERVAL '1 month - 1 day'))::int AS jours_mois,
                make_date(CASE WHEN EXTRACT(MONTH FROM mj.jour) >= 10
                                   THEN EXTRACT(YEAR FROM mj.jour)::int
                               ELSE EXTRACT(YEAR FROM mj.jour)::int - 1 END, 10, 1)              AS session_debut
         FROM mandat_jours mj
     ),
     bareme AS (
         SELECT composante, montant_mensuel, date_debut, COALESCE(date_fin, 'infinity'::date) AS date_fin
         FROM ref_indemnites_parlementaires
     ),
     fonctions AS (
         SELECT m.acteur_uid,
                CASE
                    WHEN m.type_organe = 'BUREAU' AND m.code_qualite = 'Président' THEN 'president_assemblee'
                    WHEN m.type_organe = 'BUREAU' AND m.code_qualite = 'Questeur' THEN 'questeur'
                    WHEN m.type_organe = 'BUREAU' AND m.code_qualite = 'Vice-Président' THEN 'vice_president'
                    WHEN m.type_organe = 'BUREAU' AND m.code_qualite = 'Secrétaire' THEN 'secretaire_bureau'
                    WHEN m.type_organe = 'COMPER' AND m.code_qualite = 'Président' THEN 'president_commission'
                    WHEN m.type_organe = 'COMNL' AND m.code_qualite = 'Président' THEN 'president_commission'
                    WHEN m.type_organe = 'COMPER' AND m.code_qualite = 'Rapporteur général' THEN 'rapporteur_general'
                    WHEN m.type_organe = 'OFFPAR' AND m.code_qualite = 'Président' THEN 'president_opecst'
                    END                                          AS composante,
                m.date_debut,
                LEAST(COALESCE(m.date_fin, CURRENT_DATE), CURRENT_DATE) AS date_fin
         FROM mandats m
                  JOIN organes o ON o.uid = m.organe_uid
         WHERE (m.type_organe = 'BUREAU' AND o.libelle_abrev = 'BURAN'
                    AND m.code_qualite IN ('Président', 'Questeur', 'Vice-Président', 'Secrétaire'))
            OR (m.type_organe = 'COMPER' AND m.code_qualite = 'Président')
            OR (m.type_organe = 'COMPER' AND m.code_qualite = 'Rapporteur général'
                    AND o.libelle_abrev IN ('CION_FIN', 'CION-SOC'))
            OR (m.type_organe = 'COMNL' AND m.code_qualite = 'Président' AND o.libelle_abrev = 'COMP')
            OR (m.type_organe = 'OFFPAR' AND m.code_qualite = 'Président' AND o.libelle_abrev = 'OTS')
     ),
     fonction_jours AS (
         SELECT DISTINCT f.acteur_uid, f.composante, j::date AS jour
         FROM fonctions f
                  CROSS JOIN LATERAL generate_series(f.date_debut, f.date_fin, INTERVAL '1 day') j
     ),
-- [etape:indemnites-de-fonction]
     speciales AS (
         SELECT fj.acteur_uid,
                fj.jour,
                SUM(b.montant_mensuel)                          AS montant_mensuel,
                array_agg(fj.composante ORDER BY fj.composante) AS fonctions
         FROM fonction_jours fj
                  JOIN bareme b
                       ON b.composante = fj.composante
                           AND fj.jour BETWEEN b.date_debut AND b.date_fin
         GROUP BY fj.acteur_uid, fj.jour
     ),
-- [/etape:indemnites-de-fonction]
     groupe_jour AS (
         SELECT DISTINCT ON (j.depute_uid, j.jour) j.depute_uid, j.jour, ag.groupe_id
         FROM jours j
                  JOIN acteurs_groupes ag
                       ON ag.acteur_uid = j.depute_uid
                           AND ag.groupe_legislature = j.legislature
                           AND ag.date_debut <= j.jour
                           AND (ag.date_fin IS NULL OR ag.date_fin >= j.jour)
         ORDER BY j.depute_uid, j.jour, ag.date_debut DESC, ag.groupe_id
     )
SELECT j.depute_uid,
       j.legislature,
       j.jour,
       j.jours_mois,
       j.session_debut,
       gj.groupe_id,
       COALESCE(sp.fonctions, ARRAY[]::varchar[])                                        AS fonctions,
-- [etape:montants-du-jour]
       ROUND(bb.montant_mensuel / j.jours_mois, 4)                                       AS indemnite_base,
       ROUND(br.montant_mensuel / j.jours_mois, 4)                                       AS indemnite_residence,
       ROUND(bf.montant_mensuel / j.jours_mois, 4)                                       AS indemnite_fonction,
       ROUND(COALESCE(sp.montant_mensuel, 0) / j.jours_mois, 4)                          AS indemnites_speciales,
       ROUND(bf.montant_mensuel * COALESCE(ss.fraction_retenue, 0) / j.jours_mois, 4)    AS retenue_scrutins
-- [/etape:montants-du-jour]
FROM jours j
         JOIN bareme bb ON bb.composante = 'base' AND j.jour BETWEEN bb.date_debut AND bb.date_fin
         JOIN bareme br ON br.composante = 'residence' AND j.jour BETWEEN br.date_debut AND br.date_fin
         JOIN bareme bf ON bf.composante = 'fonction' AND j.jour BETWEEN bf.date_debut AND bf.date_fin
         LEFT JOIN speciales sp ON sp.acteur_uid = j.depute_uid AND sp.jour = j.jour
         LEFT JOIN groupe_jour gj ON gj.depute_uid = j.depute_uid AND gj.jour = j.jour
         LEFT JOIN mv_deputes_scrutins_solennels_sessions ss
                   ON ss.depute_uid = j.depute_uid
                       AND ss.legislature = j.legislature
                       AND ss.session_debut = j.session_debut
                       AND NOT ss.session_en_cours;

CREATE UNIQUE INDEX IF NOT EXISTS mv_deputes_remuneration_jour_uq ON mv_deputes_remuneration_jour (depute_uid, legislature, jour);
CREATE INDEX IF NOT EXISTS mv_deputes_remuneration_jour_legislature_idx ON mv_deputes_remuneration_jour (legislature);
