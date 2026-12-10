ALTER TABLE "Instructor" ADD COLUMN "archivedAt" TIMESTAMP(3);
-- Preserve archives created before account deactivation was a separate action.
UPDATE "Instructor" i SET "archivedAt" = a."createdAt"
FROM (SELECT "targetId", MAX("createdAt") AS "createdAt" FROM "Audit"
      WHERE "action" = 'instructor.archived' GROUP BY "targetId") a
WHERE i."id" = a."targetId";
