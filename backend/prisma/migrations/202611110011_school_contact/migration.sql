CREATE TABLE "SchoolContact" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'school',
  "companyName" TEXT, "phone" TEXT, "email" TEXT, "address" TEXT,
  "taxId" TEXT, "regon" TEXT, "website" TEXT,
  "contactHours" TEXT, "additionalInfo" TEXT,
  CONSTRAINT "school_contact_singleton" CHECK ("id" = 'school')
);
