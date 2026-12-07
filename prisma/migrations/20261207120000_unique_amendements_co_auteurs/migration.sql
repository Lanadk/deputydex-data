-- Doublons (amendement, co-auteur) : la synchro dédupliquait sur row_hash seul,
-- donc un couple dont le hash avait changé d'un import à l'autre restait en
-- double. On garde la ligne la plus récente (id le plus grand).
DELETE FROM "amendements_co_auteurs" a
USING "amendements_co_auteurs" b
WHERE a."amendement_uid" = b."amendement_uid"
  AND a."acteur_uid" = b."acteur_uid"
  AND a."id" < b."id";

-- CreateIndex
CREATE UNIQUE INDEX "amendements_co_auteurs_amendement_uid_acteur_uid_key" ON "amendements_co_auteurs"("amendement_uid", "acteur_uid");
