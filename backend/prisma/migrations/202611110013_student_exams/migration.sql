ALTER TABLE "Student"
  ADD COLUMN "internalTheoryPassed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "internalPracticePassed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "stateTheoryPassed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "statePracticePassed" BOOLEAN NOT NULL DEFAULT false;
