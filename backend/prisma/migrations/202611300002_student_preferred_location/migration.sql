ALTER TABLE "Student" ADD COLUMN "preferredLocationId" TEXT;
ALTER TABLE "Student" ADD CONSTRAINT "Student_preferredLocationId_fkey"
  FOREIGN KEY ("preferredLocationId") REFERENCES "Location"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Student_preferredLocationId_idx" ON "Student"("preferredLocationId");
