# ADR-0039: The Feedback link is a second, narrower Reviewer secret, and no notification email carries the Reviewer token

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

With Comments, a team Replies to a Reviewer, and the Reviewer has to read the Reply and answer it somewhere (issue #722). A Reviewer has no account. Their only credential is the Reviewer token (ADR-0005), which opens the Widget on the customer's site and, with it, every Feedback the Project lets that Reviewer read and submit. A Reply reaches the Reviewer by email, and an email is forwarded, prefetched by scanners and read on other devices.

## Decision

- **A Feedback about a page has a Feedback link**: a secret URL bound to one Reviewer and one Feedback, distinct from the Reviewer token. It opens the Feedback page, hosted by Faster Fixes.
- **It allows reading that Feedback and its Replies, and posting a Reply as that Reviewer.** Nothing else: no Widget access, no other Feedback, no edit or delete.
- **No notification email carries the Reviewer token.** A Reviewer notification carries the Feedback link. The one exception is the Invite email, whose purpose is to deliver the Reviewer link, and which is sent on an explicit action only.
- **It does not expire.** It stops working when the Reviewer is deactivated or deleted, and when a Member uses "New link", which replaces the Reviewer token and every Feedback link of the Reviewer in one action. There is no revocation per Feedback.
- **It is rebuildable on demand**, so it is derived or encrypted, not only hashed (see ADR-0040 for the same change on the Reviewer token).
- **The API returns it only to a token holding `comments:reply`**, since the link lets its holder write as the Reviewer. No MCP tool returns it.
- **A Feedback about a Video has none**: the Share link page plays that part. An imported Feedback has none either.

## Alternatives considered

- **Putting the Reviewer link in every email.** Rejected: the Reviewer token opens the whole Project in the Widget, so each forwarded email would hand that over.
- **A sign-in for Reviewers** (an account, a password, or an address to type). Rejected: a Reviewer has no account, and the address is neither an identity nor a way to sign in.
- **Replying by email.** Out of scope: nothing handles inbound email.

## Consequences

- A Reviewer holds two kinds of secret: one Reviewer token for the Widget, and one Feedback link per Feedback. "New link" is the single action that invalidates them all.
- A leaked Feedback link exposes one Feedback and lets its holder post Replies under that Reviewer's name, until "New link" is used.
- The Feedback page has no origin check: the link is the gate, with rate limits per Feedback.
- Opening the page proves no reading, so no read state is recorded.
