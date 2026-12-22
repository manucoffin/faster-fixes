# ADR-0040: The Reviewer token is rebuildable, no longer hashed and shown once

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

A Reviewer token is stored hashed today: the dashboard shows the Reviewer link once, at creation, and a lost link means issuing a new token. The redesign (issue #722) adds the Invite email, which delivers the Reviewer link and must be resendable, and the Feedback link (ADR-0039), which is replaced together with the Reviewer token by "New link". With a hash only, resending an invite would mean a new token, and so the death of every Feedback link already sent in notification emails.

## Decision

- **The Reviewer token becomes rebuildable**: stored encrypted or derived, so the instance can produce the same Reviewer link again.
- **Resending the Invite email sends the same link.** The dashboard offers "Copy link" at any time.
- **"New link" stays the only action that changes the token**, and with it every Feedback link of the Reviewer. It sends nothing by itself.
- **The API returns the Reviewer link, never the bare token**, and only to a token holding `reviewers:write`. Through MCP, only the tools that create the link return it.

## Alternatives considered

- **Keeping the hash and resending by issuing a new link.** Rejected: it would kill every Feedback link already sent, so each resend would break the Reviewer's earlier notification emails.
- **A single-use link that drops the token in the browser.** Rejected: it breaks on mail scanners prefetching links and on a second device.
- **An invite with no secret.** Rejected: the Reviewer would still need the link from somewhere.

## Consequences

- A change of security posture, taken on purpose: whoever can read the database and its key can rebuild every Reviewer link, where a hash gave nothing. API tokens stay hashed.
- A Member or a token with `reviewers:write` can read a Reviewer's link at any time, not only at creation.
- The mechanism (encryption at rest under a key, or derivation from a server secret) is left to the spec; the precedents are ADR-0003 for Tracker tokens and ADR-0033 for the Signing secret.
- **Mechanism, chosen by spec #784**: encryption at rest. The hash stays what a request is matched against; beside it the token is stored with the ADR-0003 cipher (AES-256-GCM) under a key derived by HKDF from `BETTER_AUTH_SECRET` with the purpose label `fasterfixes:reviewer-token`, as ADR-0039 derives the Feedback link key, so no environment variable is added. Rotating that secret leaves every token valid and every Reviewer link impossible to rebuild until "New link". Reviewers created before hold a hash only and answer `reviewer_link_unavailable`.
- A self-hosted instance needs whatever secret the mechanism rests on, and existing hashed tokens cannot be rebuilt: the spec says what happens to them.
- **The token of a Reviewer born on an Open origin is stored hashed only** (spec #794). The visitor's browser makes it and sends it with their name, so the instance never handed it out and has no link to rebuild: no encrypted copy is kept, and the Reviewer answers `reviewer_link_unavailable` until "New link", which issues an ordinary, rebuildable token.
