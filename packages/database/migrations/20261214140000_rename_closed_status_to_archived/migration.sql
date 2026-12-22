-- The Archived Status is stored as `archived` (ADR-0035). API v1, the Widget
-- routes and Webhook Payload version 1 keep publishing `closed`, translated at
-- their edges. The payloads of recorded Webhook events are left as sent.

-- Archived Feedback has no Rank, so the rank trigger finds nothing to clear.
UPDATE "feedback" SET "status" = 'archived' WHERE "status" = 'closed';

-- The Status each Issue link last converged on (ADR-0025).
UPDATE "feedback_issue_link" SET "mirroredStatus" = 'archived' WHERE "mirroredStatus" = 'closed';
UPDATE "feedback_jira_issue_link" SET "mirroredStatus" = 'archived' WHERE "mirroredStatus" = 'closed';
UPDATE "feedback_linear_issue_link" SET "mirroredStatus" = 'archived' WHERE "mirroredStatus" = 'closed';
UPDATE "feedback_trello_issue_link" SET "mirroredStatus" = 'archived' WHERE "mirroredStatus" = 'closed';
