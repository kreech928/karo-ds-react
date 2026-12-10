-- Keep reservation access disabled when any account-management path deactivates a user.
CREATE FUNCTION deactivate_user_reservations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Student" SET "bookingActive" = false,
    "blockReason" = COALESCE("blockReason", 'Konto użytkownika jest nieaktywne.')
    WHERE "userId" = NEW."id";
  DELETE FROM "Session" WHERE "userId" = NEW."id";
  RETURN NEW;
END;
$$;
CREATE TRIGGER user_deactivation_reservations AFTER UPDATE OF "active" ON "User"
  FOR EACH ROW WHEN (NEW."active" = false) EXECUTE FUNCTION deactivate_user_reservations();

CREATE FUNCTION guard_student_reservations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."bookingActive" AND (NEW."archivedAt" IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM "User" WHERE "id" = NEW."userId" AND "active" = true
  )) THEN
    NEW."bookingActive" := false;
    NEW."blockReason" := COALESCE(NEW."blockReason", 'Konto nieaktywne lub profil w archiwum.');
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER student_reservation_access BEFORE INSERT OR UPDATE OF "bookingActive", "archivedAt", "userId" ON "Student"
  FOR EACH ROW EXECUTE FUNCTION guard_student_reservations();

-- Repair profiles archived before account deactivation was part of archival.
UPDATE "User" u SET "active" = false FROM "Student" s
  WHERE s."userId" = u."id" AND s."archivedAt" IS NOT NULL AND u."active" = true;
UPDATE "Student" s SET "bookingActive" = false,
  "blockReason" = COALESCE(s."blockReason", 'Konto użytkownika jest nieaktywne.')
  FROM "User" u WHERE s."userId" = u."id" AND (u."active" = false OR s."archivedAt" IS NOT NULL);
DELETE FROM "Session" se USING "User" u WHERE se."userId" = u."id" AND u."active" = false;
