-- The due date of a Feedback: a calendar day, with no time and no time zone,
-- null for none. No backfill: every existing Feedback has none.
ALTER TABLE "feedback" ADD COLUMN "dueDate" DATE;
