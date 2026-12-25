-- CreateTable
CREATE TABLE "ref_groupes_badges" (
    "id" SERIAL NOT NULL,
    "badge" VARCHAR(40) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL,
    "shape" VARCHAR(20) NOT NULL,
    "threshold" DECIMAL(10,2) NOT NULL,
    "unit" VARCHAR(20) NOT NULL,
    "min_base" INTEGER NOT NULL DEFAULT 0,
    "display_order" INTEGER NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ref_groupes_badges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ref_groupes_badges_badge_key" ON "ref_groupes_badges"("badge");
