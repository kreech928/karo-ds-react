CREATE TABLE "InstructorVehicle" (
  "instructorId" TEXT NOT NULL REFERENCES "Instructor"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InstructorVehicle_pkey" PRIMARY KEY ("instructorId", "vehicleId")
);
CREATE INDEX "InstructorVehicle_vehicleId_idx" ON "InstructorVehicle"("vehicleId");
INSERT INTO "InstructorVehicle" ("instructorId", "vehicleId")
SELECT "id", "vehicleId" FROM "Instructor" WHERE "vehicleId" IS NOT NULL;
