CREATE TABLE "InstructorUnavailableDay" (
    "instructorId" TEXT NOT NULL,
    "day" VARCHAR(10) NOT NULL,
    CONSTRAINT "InstructorUnavailableDay_pkey" PRIMARY KEY ("instructorId", "day"),
    CONSTRAINT "InstructorUnavailableDay_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "Instructor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
