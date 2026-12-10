ALTER TABLE "Instructor" ADD COLUMN "autoApproveAvailability" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "AvailabilityPlan" (
  "id" TEXT PRIMARY KEY,
  "instructorId" TEXT NOT NULL REFERENCES "Instructor"("id"),
  "dates" TEXT[] NOT NULL,
  "startTime" VARCHAR(5) NOT NULL,
  "endTime" VARCHAR(5) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT false,
  "removed" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AvailabilityPlan_instructorId_createdAt_idx" ON "AvailabilityPlan"("instructorId", "createdAt");
CREATE TABLE "AvailabilityChange" (
  "id" TEXT PRIMARY KEY,
  "planId" TEXT NOT NULL REFERENCES "AvailabilityPlan"("id"),
  "action" TEXT NOT NULL CHECK ("action" IN ('CREATE', 'UPDATE', 'DELETE')),
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED')),
  "basedOnVersion" INTEGER NOT NULL,
  "dates" TEXT[] NOT NULL,
  "startTime" VARCHAR(5) NOT NULL,
  "endTime" VARCHAR(5) NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedBy" TEXT,
  "decidedAt" TIMESTAMP(3),
  "automatic" BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX "AvailabilityChange_planId_createdAt_idx" ON "AvailabilityChange"("planId", "createdAt");
CREATE UNIQUE INDEX "availability_one_pending_change" ON "AvailabilityChange"("planId") WHERE "status" = 'PENDING';
ALTER TABLE "Availability" ADD COLUMN "planId" TEXT REFERENCES "AvailabilityPlan"("id");
CREATE INDEX "Availability_planId_idx" ON "Availability"("planId");
