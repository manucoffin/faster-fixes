-- The Feedback's text is its Description. API v1, the Widget and Video review
-- routes and Webhook Payload version 1 keep publishing `comment`, translated at
-- their edges. A rename keeps the data.
ALTER TABLE "feedback" RENAME COLUMN "comment" TO "description";
