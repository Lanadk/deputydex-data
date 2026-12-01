-- CreateTable
CREATE TABLE "ref_indemnites_parlementaires" (
    "id" SERIAL NOT NULL,
    "composante" VARCHAR(40) NOT NULL,
    "libelle" VARCHAR(100) NOT NULL,
    "montant_mensuel" DECIMAL(10,2) NOT NULL,
    "date_debut" DATE NOT NULL,
    "date_fin" DATE,
    "source" VARCHAR(300),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_indemnites_parlementaires_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ref_indemnites_parlementaires_composante_date_debut_key" ON "ref_indemnites_parlementaires"("composante", "date_debut");
