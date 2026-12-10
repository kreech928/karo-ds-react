CREATE TABLE "MfaChallenge" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "credentialHash" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "mfa_challenge_attempts" CHECK ("attempts" >= 0 AND "attempts" <= 5)
);
CREATE INDEX "MfaChallenge_expiresAt_idx" ON "MfaChallenge"("expiresAt");

CREATE OR REPLACE FUNCTION deactivate_user_reservations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Student" SET "bookingActive" = false,
    "blockReason" = COALESCE("blockReason", 'Konto użytkownika jest nieaktywne.')
    WHERE "userId" = NEW."id";
  DELETE FROM "Session" WHERE "userId" = NEW."id";
  DELETE FROM "MfaChallenge" WHERE "userId" = NEW."id";
  RETURN NEW;
END;
$$;
