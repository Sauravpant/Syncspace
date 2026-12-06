-- CreateEnum
CREATE TYPE "VersionKind" AS ENUM ('AUTO', 'MANUAL', 'RESTORE', 'AI');

-- AlterTable
ALTER TABLE "document_versions" ADD COLUMN     "kind" "VersionKind" NOT NULL DEFAULT 'MANUAL';
