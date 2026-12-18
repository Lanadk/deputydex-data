-- CreateTable
CREATE TABLE "ref_pres_elections" (
    "id" SERIAL NOT NULL,
    "slug" VARCHAR(20) NOT NULL,
    "annee" INTEGER NOT NULL,
    "tour1_date" DATE,
    "tour2_date" DATE,
    "mandat_debut" DATE,
    "mandat_fin" DATE,
    "phase" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_pres_elections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_pres_themes" (
    "id" SERIAL NOT NULL,
    "theme" VARCHAR(40) NOT NULL,
    "libelle" VARCHAR(100) NOT NULL,
    "ordre" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_pres_themes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_pres_candidats" (
    "id" SERIAL NOT NULL,
    "election" VARCHAR(20) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "nom" VARCHAR(100) NOT NULL,
    "parti" VARCHAR(100) NOT NULL,
    "parti_sigle" VARCHAR(20),
    "groupe_code" VARCHAR(20),
    "statut" VARCHAR(30) NOT NULL,
    "elu" BOOLEAN NOT NULL DEFAULT false,
    "source_url" TEXT NOT NULL,
    "site_url" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_pres_candidats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_pres_programmes" (
    "id" SERIAL NOT NULL,
    "candidat_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "titre" VARCHAR(200) NOT NULL,
    "etat" VARCHAR(20) NOT NULL,
    "date_publication" DATE,
    "url_source" TEXT NOT NULL,
    "url_archive" TEXT,
    "date_consultation" DATE,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_pres_programmes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_pres_propositions" (
    "id" SERIAL NOT NULL,
    "programme_id" INTEGER NOT NULL,
    "cle" VARCHAR(100) NOT NULL,
    "theme" VARCHAR(40) NOT NULL,
    "ordre" INTEGER NOT NULL,
    "texte" TEXT NOT NULL,
    "reference" VARCHAR(200) NOT NULL,
    "url_source" TEXT NOT NULL,
    "mesure_phare" BOOLEAN NOT NULL DEFAULT false,
    "relu_le" DATE,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_pres_propositions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ref_pres_proposition_liens" (
    "id" SERIAL NOT NULL,
    "proposition_id" INTEGER NOT NULL,
    "dossier_uid" VARCHAR(50) NOT NULL,
    "legislature" INTEGER NOT NULL,
    "justification" TEXT NOT NULL,
    "source_url" TEXT,
    "valide_le" DATE NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_pres_proposition_liens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ref_pres_elections_slug_key" ON "ref_pres_elections"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "ref_pres_themes_theme_key" ON "ref_pres_themes"("theme");

-- CreateIndex
CREATE UNIQUE INDEX "ref_pres_candidats_election_slug_key" ON "ref_pres_candidats"("election", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "ref_pres_programmes_candidat_id_version_key" ON "ref_pres_programmes"("candidat_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "ref_pres_propositions_programme_id_cle_key" ON "ref_pres_propositions"("programme_id", "cle");

-- CreateIndex
CREATE UNIQUE INDEX "ref_pres_proposition_liens_proposition_id_dossier_uid_key" ON "ref_pres_proposition_liens"("proposition_id", "dossier_uid");

-- CreateIndex
CREATE INDEX "ref_pres_proposition_liens_dossier_uid_idx" ON "ref_pres_proposition_liens"("dossier_uid");

-- AddForeignKey
ALTER TABLE "ref_pres_candidats" ADD CONSTRAINT "ref_pres_candidats_election_fkey" FOREIGN KEY ("election") REFERENCES "ref_pres_elections"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_pres_programmes" ADD CONSTRAINT "ref_pres_programmes_candidat_id_fkey" FOREIGN KEY ("candidat_id") REFERENCES "ref_pres_candidats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_pres_propositions" ADD CONSTRAINT "ref_pres_propositions_programme_id_fkey" FOREIGN KEY ("programme_id") REFERENCES "ref_pres_programmes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_pres_propositions" ADD CONSTRAINT "ref_pres_propositions_theme_fkey" FOREIGN KEY ("theme") REFERENCES "ref_pres_themes"("theme") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ref_pres_proposition_liens" ADD CONSTRAINT "ref_pres_proposition_liens_proposition_id_fkey" FOREIGN KEY ("proposition_id") REFERENCES "ref_pres_propositions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
