-- AlterTable
ALTER TABLE "AccessRequest" ADD COLUMN "amountInr" INTEGER NOT NULL DEFAULT 99,
ADD COLUMN "planDays" INTEGER NOT NULL DEFAULT 180;

-- CreateIndex
CREATE UNIQUE INDEX "AccessRequest_transactionRef_key" ON "AccessRequest"("transactionRef");
