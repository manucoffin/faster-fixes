-- What brought a Reviewer: "member", "api", "open_origin", "video" or
-- "import". Existing rows are backfilled before the column becomes required.
ALTER TABLE "reviewer" ADD COLUMN "createdVia" TEXT;

-- The import Reviewer has imported Feedback and no other, no address and no
-- encrypted token, and was created by the import that recorded its first
-- Feedback. The time condition keeps a person invited before an import under
-- the same name, whose Feedback that import joined, as "member". An import
-- may backdate `createdAt`, so the first `updatedAt` counts too.
UPDATE "reviewer" AS r
SET "createdVia" = CASE
  WHEN r."videoId" IS NOT NULL THEN 'video'
  WHEN r."email" IS NULL
    AND r."tokenEncrypted" IS NULL
    AND EXISTS (
      SELECT 1 FROM "feedback" AS f
      WHERE f."reviewerId" = r."id" AND f."origin" = 'import'
    )
    AND NOT EXISTS (
      SELECT 1 FROM "feedback" AS f
      WHERE f."reviewerId" = r."id" AND f."origin" <> 'import'
    )
    AND (
      SELECT LEAST(
        ABS(EXTRACT(EPOCH FROM (MIN(f."createdAt") - r."createdAt"))),
        ABS(EXTRACT(EPOCH FROM (MIN(f."updatedAt") - r."createdAt")))
      )
      FROM "feedback" AS f
      WHERE f."reviewerId" = r."id"
    ) <= 60
    THEN 'import'
  ELSE 'member'
END;

ALTER TABLE "reviewer" ALTER COLUMN "createdVia" SET NOT NULL;
