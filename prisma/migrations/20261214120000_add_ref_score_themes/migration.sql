-- CreateTable
CREATE TABLE "ref_score_themes" (
    "id" SERIAL NOT NULL,
    "theme" VARCHAR(40) NOT NULL,
    "libelle" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL,
    "poids" DECIMAL(6,2) NOT NULL,
    "unite" VARCHAR(20) NOT NULL,
    "seuil" DECIMAL(10,2) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_score_themes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ref_score_themes_theme_key" ON "ref_score_themes"("theme");

