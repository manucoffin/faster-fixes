-- The stored value of a Widget Reviewer token was itself accepted as a token,
-- and the dashboard handed it out in links. Hashing every stored value once
-- more keeps those links and the original ones working, while the value now at
-- rest opens nothing. A token still stored in plaintext, from before tokens
-- were hashed, is hashed twice to land in the same form.
-- Reviewers of a Video are looked up by another path and are left as they are.
UPDATE "reviewer"
SET "token" = CASE
    WHEN "token" ~ '^[0-9a-f]{64}$'
        THEN encode(sha256(convert_to("token", 'UTF8')), 'hex')
    ELSE encode(sha256(convert_to(encode(sha256(convert_to("token", 'UTF8')), 'hex'), 'UTF8')), 'hex')
END
WHERE "videoId" IS NULL;
