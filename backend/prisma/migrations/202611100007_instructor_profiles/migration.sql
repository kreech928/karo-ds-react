ALTER TABLE "Instructor"
  ADD COLUMN "givenNames" TEXT,
  ADD COLUMN "familyNames" TEXT,
  ADD COLUMN "birthDate" VARCHAR(10),
  ADD COLUMN "peselEncrypted" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "instructorNumber" TEXT,
  ADD COLUMN "licenseValidUntil" VARCHAR(10);
CREATE UNIQUE INDEX "Instructor_instructorNumber_key" ON "Instructor"("instructorNumber");
