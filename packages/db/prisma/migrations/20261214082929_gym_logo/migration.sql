-- AlterTable
ALTER TABLE "org_branding" ADD COLUMN     "logoBytes" BYTEA,
ADD COLUMN     "logoMimeType" TEXT,
ADD COLUMN     "logoUpdatedAt" TIMESTAMPTZ(3);
