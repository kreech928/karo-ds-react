CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking" ADD CONSTRAINT "booking_duration" CHECK (
  "hours" BETWEEN 1 AND 4 AND "end" = "start" + "hours" * INTERVAL '1 hour'
);
ALTER TABLE "Booking" ADD CONSTRAINT "booking_status" CHECK (
  "status" IN ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'SETTLED')
);
ALTER TABLE "Booking" ADD CONSTRAINT "booking_settlement" CHECK (
  "attended" >= 0 AND "attended" <= "charged" AND "charged" <= "hours"
);
ALTER TABLE "Booking" ADD CONSTRAINT "student_no_overlap" EXCLUDE USING gist (
  "studentId" WITH =, tstzrange("start", "end", '[)') WITH &&
) WHERE ("status" IN ('PENDING', 'CONFIRMED'));
ALTER TABLE "Booking" ADD CONSTRAINT "instructor_no_overlap" EXCLUDE USING gist (
  "instructorId" WITH =, tstzrange("start", "end", '[)') WITH &&
) WHERE ("status" IN ('PENDING', 'CONFIRMED'));
ALTER TABLE "Booking" ADD CONSTRAINT "vehicle_no_overlap" EXCLUDE USING gist (
  "vehicleId" WITH =, tstzrange("start", "end", '[)') WITH &&
) WHERE ("status" IN ('PENDING', 'CONFIRMED'));
ALTER TABLE "Availability" ADD CONSTRAINT "availability_range" CHECK ("end" > "start");
ALTER TABLE "Availability" ADD CONSTRAINT "availability_status" CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED'));
ALTER TABLE "VehicleBlock" ADD CONSTRAINT "vehicle_block_range" CHECK ("end" > "start");
ALTER TABLE "Student" ADD CONSTRAINT "course_type" CHECK ("courseType" IN ('FULL', 'SUPPLEMENTARY'));
ALTER TABLE "Student" ADD CONSTRAINT "emergency_limit" CHECK ("emergencyLimit" >= 0);
