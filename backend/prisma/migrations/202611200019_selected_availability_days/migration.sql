ALTER TABLE "AvailabilityPlan" ADD COLUMN "sourcePlanId" TEXT REFERENCES "AvailabilityPlan"("id");
ALTER TABLE "AvailabilityChange" ADD COLUMN "sourceRequestId" TEXT REFERENCES "AvailabilityChange"("id");
ALTER TABLE "AvailabilityChange" DROP CONSTRAINT "AvailabilityChange_status_check";
ALTER TABLE "AvailabilityChange" ADD CONSTRAINT "AvailabilityChange_status_check"
  CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'));
