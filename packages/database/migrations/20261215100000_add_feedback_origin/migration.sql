-- A Feedback's origin: "widget", "video" or "import". Existing rows are
-- backfilled before the column becomes required.
ALTER TABLE "feedback" ADD COLUMN "origin" TEXT;

-- An import was only recognisable by its Reviewer's default name or by the
-- `source` an import writes into the metadata. An older import under a custom
-- Reviewer name reads as "widget": accepted, nobody holds a link to it.
UPDATE "feedback" AS f
SET "origin" = CASE
  WHEN f."videoId" IS NOT NULL THEN 'video'
  WHEN r."name" = 'Imported feedback'
    OR (jsonb_typeof(f."metadata") = 'object' AND f."metadata" ? 'source')
    THEN 'import'
  ELSE 'widget'
END
FROM "reviewer" AS r
WHERE r."id" = f."reviewerId";

ALTER TABLE "feedback" ALTER COLUMN "origin" SET NOT NULL;
