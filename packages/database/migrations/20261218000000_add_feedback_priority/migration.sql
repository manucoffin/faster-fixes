-- The Priority of a Feedback: 1 low, 2 medium, 3 high, 4 urgent, null for
-- none. No backfill: every existing Feedback has none.
ALTER TABLE "feedback" ADD COLUMN "priority" INTEGER;
