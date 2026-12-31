-- Ce que certaines étapes d'un dossier précisent : la loi promulguée, la décision du
-- Conseil constitutionnel, le type de motion ou de déclaration. Vides jusqu'au prochain import.
-- AlterTable
ALTER TABLE "acte_legislatif" ADD COLUMN "precision_acte" TEXT,
ADD COLUMN "reference" TEXT,
ADD COLUMN "url" TEXT;
