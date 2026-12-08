-- AlterTable
ALTER TABLE "Attempt" ADD COLUMN "durationSeconds" INTEGER;

-- AlterTable
ALTER TABLE "QuestionAsset" ADD COLUMN "data" BYTEA;

-- CreateIndex
CREATE INDEX "QuestionAsset_storageKey_idx" ON "QuestionAsset"("storageKey");
