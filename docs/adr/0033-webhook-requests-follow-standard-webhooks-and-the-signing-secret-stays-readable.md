# ADR-0033: Webhook requests follow Standard Webhooks, and the Signing secret stays readable

- **Status**: Accepted
- **Date**: 2026-12-04

## Context

A receiver must be able to check that a request came from Faster Fixes. Every webhook product surveyed signs with HMAC-SHA256, each with its own headers and signed string; Standard Webhooks is a published wire format with receiver libraries in nine languages (issue #634). HMAC needs the secret itself on both sides, so it cannot be stored hashed as the API token is (issue #639).

## Decision

- **Standard Webhooks, as it is.** Headers `webhook-id`, `webhook-timestamp` and `webhook-signature: v1,<base64>`; HMAC-SHA256 over `id.timestamp.body`. Symmetric `v1` only. No house scheme and no `FasterFixes-*` header.
- **`webhook-id` is the Webhook event id**, the same value as `id` in the body. The Delivery id stays internal.
- **`webhook-timestamp` is the time of the request.** The signature is recomputed on every Attempt, while the body and the id stay identical.
- **Every request is signed**, the test event included. There is no unsigned mode: verifying is the receiver's choice.
- **Faster Fixes generates the Signing secret**, one per Webhook endpoint: `whsec_` followed by 32 random bytes in base64. A customer never supplies one.
- **The Signing secret is encrypted at rest** (AES-256-GCM, the pattern of ADR-0003) under a dedicated key, `WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY`. The key is optional at boot; while it is missing, webhooks are unavailable and the screen says what to configure.
- **The Signing secret stays readable** by an `owner` or `admin`: masked by default, with a reveal action.
- **Rotation opens a fixed 24 hour overlap** during which each Attempt carries both signatures. An endpoint has at most two secrets; an action expires the old one at once. An Attempt is signed with the secrets valid when it is sent.

## Alternatives considered

- **A house signature scheme.** Rejected: every receiver would write and test its own verification, where the Standard Webhooks libraries already exist.
- **An unsigned mode for no-code receivers.** Rejected: a Zapier, Make or n8n catch hook simply ignores the headers, so a switch would only add a way to weaken an endpoint.
- **A secret shown once**, like the API token. Rejected: the secret is encrypted at rest either way, so hiding it protects nothing, and a lost secret would force a needless rotation.
- **A secret supplied by the customer.** Rejected: weak secrets, and nothing a generated one cannot do.
- **Requiring the encryption key at boot, or deriving it from the auth secret.** Rejected: the first breaks the upgrade of existing self-hosted instances, the second ties two unrelated secrets together.

## Consequences

- The wire format is fixed once customers verify against it: changing the headers or the signed string breaks every receiver.
- Two credentials behave differently on purpose: the API token is hashed and shown once, the Signing secret is encrypted and readable. The Signing secret authenticates no one to Faster Fixes.
- Losing `WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY` makes every Signing secret unreadable: each endpoint then needs a new one.
- Disabling an endpoint or changing its URL keeps the secret; rotation is always an explicit act. Deleting the endpoint destroys it.
