# Outbound webhook conventions from primary sources

Research for issue #634, part of the map #629 (outbound webhooks v1). Sources read on 2026-12-03.

Question: what do the primary sources prescribe for a sender of webhooks, so the signing, payload and delivery decisions rest on established conventions rather than invention?

Every claim links to the page that owns it. "Unverified" means the source was searched and does not state it, or the statement could not be traced to a first-party page.

## Synthesis

1. **Signature scheme.** Everyone signs with HMAC-SHA256 over the raw request body. The split is on what else is signed. Standard Webhooks and Svix sign `id.timestamp.body` and send three headers. Stripe signs `timestamp.body` in one structured header. GitHub and Linear sign the body alone. Signing the id and the timestamp is the only variant that makes both replay protection and idempotency tamper-proof, and it is the one the spec calls for.
2. **Standard Webhooks is Svix's scheme with neutral header names.** Same signed content, same `v1,<base64>` signature format, same `whsec_` base64 secret. The Svix JavaScript library is a wrapper around the `standardwebhooks` package that maps `svix-*` headers to `webhook-*`. Adopting Standard Webhooks gives receivers nine official verification libraries with a 5 minute tolerance built in, with no library to publish on the sender side.
3. **Replay protection.** A signed attempt timestamp plus a tolerance on the receiver: 5 minutes in the Stripe, Svix and Standard Webhooks libraries, 1 minute for Linear. GitHub has no timestamp and relies on the delivery id alone. The timestamp is regenerated on every attempt (Stripe, Standard Webhooks) while the message id stays stable across retries, so the id doubles as the idempotency key.
4. **Secret rotation.** The convention is an overlap window during which each delivery carries one signature per active secret, and the receiver accepts if any matches: space-delimited in Standard Webhooks and Svix (default 24 hours), repeated `v1=` entries in Stripe (up to 7 days). GitHub and Linear document no overlap.
5. **Retries.** Success is any `2xx` everywhere except Linear (exactly 200). Redirects are failures (Standard Webhooks, Svix, Stripe). Schedules are exponential over days: Standard Webhooks example 10 attempts over about 75 hours, Svix 8 attempts over about 27.5 hours, Stripe up to 3 days. Linear retries 3 times over about 7 hours. GitHub does not retry at all. Timeouts: 5 seconds (Linear), 10 seconds (GitHub), 15 to 30 seconds recommended (Standard Webhooks), 30 seconds (Svix).
6. **Ordering.** No source guarantees order by default. Stripe states the absence explicitly and Svix calls it best effort, offering a separate blocking FIFO endpoint type. Receivers are told to dedupe by id and refetch state when order matters.
7. **Endpoint health.** Standard Webhooks says to disable an endpoint that fails consistently and to notify the owner on another channel such as email. Svix disables after 5 days of continuous failure and emits an operational event. Stripe disables after "several days". Linear "might" disable. GitHub documents nothing.
8. **Envelope.** The common core is an event type, a time of occurrence and a `data` object. Standard Webhooks recommends `type` (dot-delimited), `timestamp` (ISO 8601) and `data`, and keeps the message id in the header rather than the body. Stripe carries `id`, `type`, `created` and `api_version` in the body. Version pinning exists only at Stripe, and Stripe now recommends unversioned thin events for new integrations. Standard Webhooks treats thin versus full as a spectrum and recommends payloads under 20 kB.

Implication for a sender choosing today: the Standard Webhooks symmetric scheme (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64>`, `whsec_` secret) is the only option that is a published spec, matches a major vendor's wire format, supports rotation by design, and ships receiver libraries. It does not constrain the payload, so a full payload that also works in a Zapier, Make or n8n catch hook stays compatible.

## Comparison

| Topic | Standard Webhooks | Svix | Stripe | GitHub | Linear |
| --- | --- | --- | --- | --- | --- |
| Algorithm | HMAC-SHA256 (`v1`), ed25519 (`v2a`) | HMAC-SHA256 | HMAC-SHA256 | HMAC-SHA256 (SHA-1 legacy) | HMAC-SHA256 |
| Signed content | `id.timestamp.body` | `id.timestamp.body` | `timestamp.body` | body | body |
| Headers | `webhook-id`, `webhook-timestamp`, `webhook-signature` | `svix-id`, `svix-timestamp`, `svix-signature` | `Stripe-Signature: t=..,v1=..` | `X-Hub-Signature-256: sha256=..` | `Linear-Signature` |
| Encoding | base64 | base64 | hex | hex | hex |
| Secret | `whsec_` + base64, 24 to 64 bytes | `whsec_` + base64 | `whsec_` prefix | free text, high entropy | shown on the webhook page |
| Timestamp tolerance | "some allowable tolerance", 5 min in libraries | 5 min in libraries | 5 min in libraries | none | 1 min |
| Rotation overlap | yes, space-delimited signatures | yes, default 24 h | yes, up to 7 days | not documented | not documented |
| Automatic retries | recommended, multi-day exponential with jitter | 8 attempts, about 27.5 h | up to 3 days, exponential | none | 3 retries, about 7 h |
| Success | `2xx` | `2xx` | `2xx` | `2XX` | 200 only |
| Timeout | 15 to 30 s recommended | 30 s | not stated | 10 s | 5 s |
| Ordering | not addressed | best effort, FIFO opt-in | explicitly not guaranteed | not addressed | not addressed |
| Auto-disable | recommended, with notification | after 5 days, operational event | after several days | not documented | "might be disabled" |

## Standard Webhooks

Source: the specification, version 1.0.0, <https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md>. All claims in this section come from that document unless another URL is given.

**Signature scheme**

- Signed content is `msg_id.timestamp.payload`, joined by full stops. The id and timestamp must not be user controlled, or at least must not contain a `.`.
- Symmetric: `signature = base64(HMAC-SHA256(key=secret, msg="msg_id.timestamp.payload"))`, where the key is the base64-decoded part after `whsec_`. Signature identifier `v1`, serialized as `v1,<base64>`.
- Asymmetric: ed25519 over the SHA-256 hash of `endpoint_id.msg_id.timestamp.payload`, identifier `v2a`, keys serialized with `whsk_` and `whpk_`. The earlier `v1a` is deprecated. The spec says to prefer asymmetric signatures, and also describes symmetric ones as fast, simple and ubiquitous.
- Secret: random, between 24 bytes and 64 bytes, base64 encoded, prefixed with `whsec_`. Symmetric keys must be unique per endpoint.
- Headers, with exact names: `webhook-id`, `webhook-timestamp` (integer unix seconds), `webhook-signature`.
- The body sent must be byte-identical to the body signed. Receivers must not parse and re-serialize JSON before verifying.
- Receivers must use a constant-time comparison.

**Replay protection**

- `webhook-timestamp` is the time of the attempt, updated on every retry. Receivers verify it is "within some allowable tolerance of the current timestamp". The spec gives no number.
- `webhook-id` identifies the event and "remains the same no matter how many times a webhook that has failed is retried". Receivers use it as an idempotency key, for example "save the IDs in redis for 5 minutes".

**Secret rotation**

- `webhook-signature` is a space-delimited list "to support zero downtime secret rotation". The sender signs with the current key and the old key "for a set period of time". Receivers try each signature until one matches. The spec gives no duration.

**Retries**

- Recommended: a schedule "spanning multiple days, with an exponential backoff", with random jitter.
- Example schedule: immediately, 5 seconds, 5 minutes, 30 minutes, 2 hours, 5 hours, 10 hours, 14 hours, 20 hours, 24 hours. That is 10 attempts, the last one 75 hours 35 minutes after the first.
- Success is a `2xx` status. `3xx` is a failure and redirects should not be followed. `410 Gone` means the sender should disable the endpoint. `429`, `502` and `504` mean throttle. A `retry-after` response header should be honored.
- Request timeout: "somewhere between 15 and 30s".

**Ordering**: not addressed by the spec.

**Endpoint health**

- When delivery fails consistently over a long period, "it is important to both: notify the consumers using other channels (e.g. email), and is recommended to disable future delivery to the endpoint".
- Recommended extras: a list of failed messages with failure reasons, manual replay of single messages and of a time range, multiple endpoints per customer, an endpoint management API.

**Envelope and versioning**

- The spec "does not dictate the structure" of the payload. It recommends JSON with `type` (full-stop delimited, hierarchical, such as `user.created`), `timestamp` (when the event occurred, ISO 8601) and `data`.
- Event type identifiers should use `[a-zA-Z0-9_]` segments. Consumers should choose which event types each endpoint receives, with filtering done by the sender.
- Thin versus full is "not a binary decision". Full payloads save the consumer an API call. Thin payloads are more future proof and allow audited access to data.
- Payload size: recommended "usually smaller than 20kb".
- Versioning: not addressed by the spec.

**Other sender duties**: HTTPS is advisable, static source IPs are a common request, and SSRF protection is called out explicitly: filter internal IP addresses through a proxy and isolate the webhook workers in their own subnet.

**Libraries**

- Official: Python, JavaScript/TypeScript (`standardwebhooks` on npm), Java/Kotlin, Rust, Go, Ruby, PHP, C#, Elixir. Community: C# (.NET), Java, Swift. <https://github.com/standard-webhooks/standard-webhooks/blob/main/README.md>
- The JavaScript library enforces a tolerance of 5 minutes in both directions (`WEBHOOK_TOLERANCE_IN_SECONDS = 5 * 60`), splits the signature header on spaces, and compares in constant time. It can also sign, so a sender can use it too. <https://github.com/standard-webhooks/standard-webhooks/blob/main/libraries/javascript/src/index.ts>

## Svix

**Signature scheme**

- Headers `svix-id`, `svix-timestamp` (seconds since epoch), `svix-signature`. Signed content is `${svix_id}.${svix_timestamp}.${body}`. HMAC-SHA256, keyed with the base64-decoded part of the secret after `whsec_`, output base64. The header is a space-delimited list of signatures, each prefixed with a version such as `v1,`. <https://docs.svix.com/receiving/verifying-payloads/how-manual>
- Paid plans can rename the headers to the `webhook-` prefix. <https://docs.svix.com/receiving/verifying-payloads/how-manual>
- Secret format: "`base64` encoded random bytes optionally prefixed with `whsec_`", pattern `^(whsec_|whsk_|whsk1_|whpk_|whpk1_)?[a-zA-Z0-9+/=]{32,100}$`. <https://api.svix.com/api/v1/openapi.json>

**Replay protection**

- "Our libraries automatically reject webhooks with a timestamp that are more than five minutes away". <https://docs.svix.com/receiving/verifying-payloads/why>
- The sender may supply an `eventId` per message, which "should not contain the '.' character". <https://api.svix.com/api/v1/openapi.json>

**Secret rotation**

- "The previous secret will remain valid for the specified grace period (default 24 hours)." <https://api.svix.com/api/v1/openapi.json> (operation `POST /api/v1/app/{app_id}/endpoint/{endpoint_id}/secret/rotate`)
- Unverified from the product docs: that both signatures are sent during the window. It follows from the space-delimited header format above, and Svix's glossary states it, but the glossary is marketing content rather than product documentation. <https://www.svix.com/resources/glossary/secret-rotation/>

**Retries**

- Schedule, each delay counted from the previous failure: immediately, 5 seconds, 5 minutes, 30 minutes, 2 hours, 5 hours, 10 hours, 10 hours. That is 8 attempts over about 27 hours 35 minutes. <https://docs.svix.com/retries>
- Success is `2xx` (200 to 299). `3xx` redirects are failures. The response is expected within 30 seconds. <https://docs.svix.com/retries>
- A receiver can stop retries with the response header `webhook-delivery: abort-message`, and can ask for a later retry with `Retry-After` (best effort, at most 7 days). <https://docs.svix.com/retries>
- Manual recovery: resend a single message, "Recover Failed" from a date, "Replay Missing". <https://docs.svix.com/retries>

**Ordering**: regular webhooks "are delivered independently and order is on a best effort basis". FIFO endpoints are a separate opt-in type where each delivery blocks the next. <https://docs.svix.com/advanced-endpoints/fifo-endpoints>

**Endpoint health**

- An endpoint is disabled when all attempts fail for 5 days. The clock starts only after several failures within 24 hours, with at least 12 hours between the first and the last. An `EndpointDisabledEvent` operational webhook goes to the Svix customer (the sender), and a `message.attempt.exhausted` operational webhook is sent when a message runs out of attempts. The behavior can be turned off. <https://docs.svix.com/retries>

**Envelope and versioning**

- The payload is fully controlled by the sender. The event type travels as a message property, pattern `^[a-zA-Z0-9\-_.]+$`, with period-delimited names recommended (`<group>.<event>`). Schemas are JSON Schema Draft 7 and are not enforced. <https://docs.svix.com/event-types>
- Payload limit: under 1 MiB serialized. Payload retention defaults to 90 days. <https://api.svix.com/api/v1/openapi.json>
- Event type versioning guidance: unverified, the event types page gives none.

**Libraries**

- Verification examples for JavaScript, Python, Rust, Go, Java, Kotlin, Ruby, C# and PHP, plus a CLI. <https://docs.svix.com/receiving/verifying-payloads/how>
- The Svix JavaScript `Webhook` class imports `Webhook` from `standardwebhooks` and maps `svix-*` headers onto `webhook-*`, which shows the two wire formats are the same. <https://github.com/svix/svix-webhooks/blob/main/javascript/src/webhook.ts>

## Stripe

Source for this section unless another URL is given: <https://docs.stripe.com/webhooks>.

**Signature scheme**

- One header, `Stripe-Signature`, a comma-separated list of `key=value` entries: `t=<unix seconds>` and one or more `v1=<hex>`. Receivers "must accept unknown entries and must not depend on a fixed entry count or order".
- `signed_payload` is the timestamp, the character `.`, and the unmodified request body. The signature is HMAC-SHA256 keyed with the endpoint signing secret, compared in constant time.
- The signing secret begins with `whsec_` and is revealed in the dashboard or returned by the API when the endpoint is created.
- Sandbox deliveries add a fake `v0` signature that receivers must ignore.

**Replay protection**

- The timestamp is part of the signed payload. "Our libraries have a default tolerance of 5 minutes between the timestamp and the current time." A tolerance of `0` disables the check.
- "If Stripe retries an event [...] then we generate a new signature and timestamp for the new delivery attempt."
- Duplicates: "Webhook endpoints might occasionally receive the same event more than once." Receivers log processed event ids and skip them.

**Secret rotation**

- Rolling a secret can expire the old one immediately or "delay its expiration for up to 7 days". "During this time, multiple secrets are active for the endpoint. Stripe generates one signature per secret until expiration." Receivers verify that at least one `v1` entry matches.

**Retries**

- "Stripe attempts to deliver events to your destination for up to three days with an exponential back off in live mode." Sandbox: "three times over the course of a few hours". The exact schedule is not published.
- Success is a `2xx` status, returned "before any complex logic that could cause a timeout". Redirects are failures: "We consider redirect responses to webhook requests as failures."
- Timeout value: unverified, the page lists "Timed out" as a failure without a number.
- A manual resend does not cancel automatic retries. Undelivered events can be listed through the API for 30 days. <https://docs.stripe.com/events/manage-webhook-endpoints>

**Ordering**: "Stripe doesn't guarantee the delivery of events in the order that they're generated." Receivers must not depend on order or on `created` to sort, and can fetch missing objects from the API.

**Endpoint health**

- "If a webhook endpoint has been unresponsive or responding with errors for several days [...] we stop delivery attempts to that endpoint and disable it in your webhook configuration." <https://support.stripe.com/questions/why-is-stripe-trying-to-reach-my-webhook-endpoints>
- Email notification of the owner before disabling: unverified. Earlier versions of the docs described it, and the pages read on 2026-12-03 do not.
- Retries for an event stop if the destination is disabled or deleted when the retry is due.

**Envelope and versioning**

- Snapshot events deliver the whole `Event` object: `id` (`evt_...`), `type`, `created` (unix seconds), `api_version`, `livemode`, `data.object` and `data.previous_attributes`. <https://docs.stripe.com/events/how-events-work>
- Snapshot events are pinned: "The API version of a snapshot destination is fixed when the destination is created, and the payload structure is tied to that version." <https://docs.stripe.com/events/how-events-work>
- Thin events carry only `id`, `type`, `created` (ISO 8601), `livemode` and a `related_object` with id, type and API URL. They are unversioned, and the receiver fetches the current state. "For new integrations, use thin events." <https://docs.stripe.com/events/how-events-work>
- At most 16 event destinations per account. <https://docs.stripe.com/events/how-events-work>

**Libraries**: verification ships inside the official Stripe SDKs and only fits Stripe's own header format.

## GitHub

**Signature scheme**

- `X-Hub-Signature-256` carries `sha256=` followed by the HMAC-SHA256 hex digest of the payload, keyed with the webhook secret. `X-Hub-Signature` (HMAC-SHA1) "is only included for legacy purposes". Neither header is sent when no secret is configured. <https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries>
- The secret is user supplied, "a random string of text with high entropy". Receivers must use a constant-time comparison, never `==`. <https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries>
- Nothing but the body is signed. There is no timestamp.

**Replay protection**

- "you can use the X-GitHub-Delivery header to ensure that each delivery is unique per event". A redelivery keeps the same `X-GitHub-Delivery` value. <https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks>
- The delivery id is not covered by the signature, since only the body is signed.

**Secret rotation**: no overlap mechanism documented. The secret can be changed in the webhook settings. <https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries>

**Retries**

- "GitHub does not automatically redeliver failed deliveries." <https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries>
- Manual or scripted redelivery is possible for deliveries "that occurred in the past 3 days". <https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks>
- "Your server should respond with a 2XX response within 10 seconds of receiving a webhook delivery." Slower responses are recorded as failures. <https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks>

**Ordering**: not addressed in the pages read.

**Endpoint health**: no automatic disabling documented in the pages read.

**Envelope and versioning**

- Metadata lives in headers: `X-GitHub-Hook-ID`, `X-GitHub-Event` (the event name), `X-GitHub-Delivery` (a GUID), `User-Agent` starting with `GitHub-Hookshot/`. The body is a full payload with common keys `action`, `sender`, `repository`, `organization`, `installation`. <https://docs.github.com/en/webhooks/webhook-events-and-payloads>
- "Payloads are capped at 25 MB." Larger payloads are not delivered. <https://docs.github.com/en/webhooks/webhook-events-and-payloads>
- No event id, created time or version in a shared envelope.

**Libraries**: the docs show hand-written verification in Ruby, Python, JavaScript and TypeScript. <https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries>

## Linear

Source for this section unless another URL is given: <https://linear.app/developers/webhooks>.

**Signature scheme**

- `Linear-Signature` contains "a hex-encoded HMAC-SHA256 signature of the raw body contents, signed using the webhook's signing secret". No prefix. The secret is shown on the webhook's detail page.
- Other headers: `Linear-Delivery` (a UUID v4 that identifies the payload), `Linear-Event` (the entity type), `Linear-Timestamp` (unix milliseconds), `User-Agent: Linear-Webhook`.

**Replay protection**

- The timestamp is signed because it is in the body: `webhookTimestamp`, unix milliseconds. "We recommend that you verify it's within a minute of the time your system sees it to guard against replay attacks."
- Idempotency guidance for receivers: none on the page.

**Secret rotation**: not documented.

**Retries**

- The receiver must answer with HTTP 200. A delivery fails when the server is unavailable, "takes longer than 5 seconds (5000ms) to respond, or responds with a non-200 HTTP status code".
- "the push will be retried a maximum of 3 times [...] after 1 minute, 1 hour, and finally after 6 hours".

**Ordering**: not addressed.

**Endpoint health**: "If the webhook URL continues to be unresponsive the webhook might be disabled by Linear, and must be re-enabled again manually." No threshold and no notification are documented.

**Envelope and versioning**

- Data change events carry `action` (`create`, `update`, `remove`), `type`, `actor`, `createdAt`, `data` (the full entity), `url`, `updatedFrom` (previous values on update), `webhookTimestamp`, `webhookId` and `organizationId`.
- No event id in the body (the delivery id is a header) and no version field.
- The endpoint must be a "publicly accessible HTTPS, non-localhost URL". Source IP addresses are published as a second check.

**Libraries**: `@linear/sdk` exports `LinearWebhookClient`, whose `verify` compares in constant time and rejects a timestamp more than 60 seconds off. It only fits Linear's format. <https://github.com/linear/linear/blob/master/packages/sdk/src/webhooks/client.ts>

## Not verified

- Stripe: the request timeout value, the exact retry schedule, and whether the owner is still emailed before an endpoint is disabled.
- Svix: a product documentation page stating that both signatures are sent during a rotation window.
- GitHub: any ordering statement or automatic disabling, in pages other than the six read here.
- Standard Webhooks: the spec gives no tolerance number, no rotation overlap duration, no ordering statement and no versioning guidance. The numbers quoted for it come from its example schedule and its reference library.
