-- AlterTable
ALTER TABLE "monitor_data_download" ADD COLUMN     "imported_checksum" TEXT,
ADD COLUMN     "imported_at" TIMESTAMP(3);
