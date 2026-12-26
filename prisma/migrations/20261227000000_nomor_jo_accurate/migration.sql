-- Nomor JO kini nomor dokumen Accurate yang utuh. JO lama semuanya dibuat dari SO.
ALTER TABLE "JobOrder" ADD COLUMN "invoiceNumber" TEXT;
ALTER TABLE "JobOrder" ADD COLUMN "documentType" TEXT NOT NULL DEFAULT 'SO';
UPDATE "JobOrder" SET "number" = UPPER(TRIM("soNumber"));
ALTER TABLE "JobOrder" DROP COLUMN "soNumber";
