-- The machine used is recorded with the hours, so that changing the machine of an
-- operation later does not move its past hours.
ALTER TABLE "Saisie" ADD COLUMN "machineId" INTEGER;

-- Hours already recorded: the machine of their operation is the best knowledge.
UPDATE "Saisie" s SET "machineId" = o."machineId" FROM "Operation" o WHERE o."id" = s."operationId";

CREATE INDEX "Saisie_machineId_idx" ON "Saisie"("machineId");

ALTER TABLE "Saisie" ADD CONSTRAINT "Saisie_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
