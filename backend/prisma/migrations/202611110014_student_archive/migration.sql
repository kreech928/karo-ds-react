ALTER TABLE "Student"
  ADD COLUMN "archivedAt" TIMESTAMP(3),
  ADD COLUMN "archivedBy" TEXT,
  ADD COLUMN "archiveReason" TEXT,
  ADD COLUMN "archiveComment" TEXT,
  ADD COLUMN "refundAmountCents" INTEGER,
  ADD CONSTRAINT "student_refund_nonnegative" CHECK ("refundAmountCents" IS NULL OR "refundAmountCents" >= 0),
  ADD CONSTRAINT "student_archive_reason" CHECK ("archiveReason" IS NULL OR "archiveReason" IN ('COMPLETED', 'WITHDRAWN', 'NON_PAYMENT', 'OTHER'));
CREATE INDEX "Student_archivedAt_idx" ON "Student"("archivedAt");
