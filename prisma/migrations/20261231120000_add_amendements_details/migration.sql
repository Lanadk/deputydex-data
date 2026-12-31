-- Détail d'un amendement : tableau de crédits, amendement parent, amendements
-- identiques et article visé. Vides jusqu'au prochain import des amendements.
-- AlterTable
ALTER TABLE "amendements" ADD COLUMN "amendement_parent_uid" TEXT,
ADD COLUMN "credits" JSONB,
ADD COLUMN "discussion_identique_id" TEXT,
ADD COLUMN "division_url" TEXT;

-- CreateTable
CREATE TABLE "scrutins_amendements" (
    "scrutin_uid" VARCHAR(50) NOT NULL,
    "amendement_uid" TEXT NOT NULL,

    CONSTRAINT "scrutins_amendements_pkey" PRIMARY KEY ("scrutin_uid")
);

-- CreateTable
CREATE TABLE "debats_points_amendements" (
    "point_id" VARCHAR(20) NOT NULL,
    "amendement_uid" TEXT NOT NULL,

    CONSTRAINT "debats_points_amendements_pkey" PRIMARY KEY ("point_id","amendement_uid")
);

-- CreateIndex
CREATE INDEX "scrutins_amendements_amendement_uid_idx" ON "scrutins_amendements"("amendement_uid");

-- CreateIndex
CREATE INDEX "debats_points_amendements_amendement_uid_idx" ON "debats_points_amendements"("amendement_uid");

-- CreateIndex
CREATE INDEX "amendements_texte_leg_ref_discussion_identique_id_idx" ON "amendements"("texte_leg_ref", "discussion_identique_id");

-- CreateIndex
CREATE INDEX "amendements_amendement_parent_uid_idx" ON "amendements"("amendement_parent_uid");

-- AddForeignKey
ALTER TABLE "scrutins_amendements" ADD CONSTRAINT "scrutins_amendements_scrutin_uid_fkey" FOREIGN KEY ("scrutin_uid") REFERENCES "scrutins"("uid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrutins_amendements" ADD CONSTRAINT "scrutins_amendements_amendement_uid_fkey" FOREIGN KEY ("amendement_uid") REFERENCES "amendements"("uid") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debats_points_amendements" ADD CONSTRAINT "debats_points_amendements_point_id_fkey" FOREIGN KEY ("point_id") REFERENCES "debats_points"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "debats_points_amendements" ADD CONSTRAINT "debats_points_amendements_amendement_uid_fkey" FOREIGN KEY ("amendement_uid") REFERENCES "amendements"("uid") ON DELETE CASCADE ON UPDATE CASCADE;
