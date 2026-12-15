-- CreateTable
CREATE TABLE "ref_score_scenarios" (
    "id" SERIAL NOT NULL,
    "scenario" VARCHAR(40) NOT NULL,
    "libelle" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    "par_defaut" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_score_scenarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_score_scenario_poids" (
    "scenario" VARCHAR(40) NOT NULL,
    "theme" VARCHAR(40) NOT NULL,
    "poids" DECIMAL(6,2) NOT NULL,

    CONSTRAINT "ref_score_scenario_poids_pkey" PRIMARY KEY ("scenario","theme")
);

-- CreateIndex
CREATE UNIQUE INDEX "ref_score_scenarios_scenario_key" ON "ref_score_scenarios"("scenario");

-- Un seul scénario par défaut (index partiel, hors schéma Prisma).
CREATE UNIQUE INDEX "ref_score_scenarios_un_par_defaut" ON "ref_score_scenarios"("par_defaut") WHERE "par_defaut";

-- AddForeignKey
ALTER TABLE "ref_score_scenario_poids" ADD CONSTRAINT "ref_score_scenario_poids_scenario_fkey" FOREIGN KEY ("scenario") REFERENCES "ref_score_scenarios"("scenario") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_score_scenario_poids" ADD CONSTRAINT "ref_score_scenario_poids_theme_fkey" FOREIGN KEY ("theme") REFERENCES "ref_score_themes"("theme") ON DELETE RESTRICT ON UPDATE CASCADE;