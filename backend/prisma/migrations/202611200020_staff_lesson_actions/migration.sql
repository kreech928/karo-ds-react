ALTER TABLE "Booking" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0);
ALTER TABLE "Booking" ADD COLUMN "outcome" TEXT CHECK ("outcome" IN ('COMPLETED', 'NOT_HELD'));
UPDATE "Booking" SET "outcome" = CASE WHEN "attended" > 0 THEN 'COMPLETED' ELSE 'NOT_HELD' END WHERE "status" = 'SETTLED';
CREATE TABLE "BookingReschedule" (
  "id" TEXT PRIMARY KEY,
  "bookingId" TEXT NOT NULL REFERENCES "Booking"("id") ON DELETE CASCADE,
  "instructorId" TEXT NOT NULL REFERENCES "Instructor"("id"),
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"("id"),
  "locationId" TEXT NOT NULL REFERENCES "Location"("id"),
  "start" TIMESTAMPTZ(3) NOT NULL,
  "end" TIMESTAMPTZ(3) NOT NULL,
  "hours" INTEGER NOT NULL CHECK ("hours" BETWEEN 1 AND 4),
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED')),
  "basedOnVersion" INTEGER NOT NULL,
  "manualOverride" BOOLEAN NOT NULL DEFAULT false,
  "reason" TEXT NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "decidedBy" TEXT,
  "decidedAt" TIMESTAMP(3),
  CHECK ("end" = "start" + "hours" * INTERVAL '1 hour')
);
CREATE INDEX "BookingReschedule_bookingId_createdAt_idx" ON "BookingReschedule"("bookingId", "createdAt");
CREATE UNIQUE INDEX "booking_one_pending_reschedule" ON "BookingReschedule"("bookingId") WHERE "status" = 'PENDING';
