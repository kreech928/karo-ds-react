CREATE TABLE "VehicleFault" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "start" TIMESTAMPTZ(3) NOT NULL,
  "end" TIMESTAMPTZ(3),
  "comment" TEXT NOT NULL,
  "closedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vehicle_fault_range" CHECK ("end" IS NULL OR "end" > "start")
);
CREATE INDEX "VehicleFault_vehicleId_start_idx" ON "VehicleFault"("vehicleId", "start");
