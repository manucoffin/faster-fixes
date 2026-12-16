-- Stored answers are now encrypted at rest: the rows kept in clear before are
-- deleted rather than encrypted, since each lives 24 hours at most.
DELETE FROM "api_idempotency_key";
