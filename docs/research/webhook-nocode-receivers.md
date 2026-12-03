# No-code webhook receivers

> What the catch-hook receivers of Zapier, Make and n8n accept and expect, and how BugHerd, Userback and Marker.io expose webhooks to them, read from primary sources on 2026-12-03. Research for [#637](https://github.com/manucoffin/faster-fixes/issues/637), part of the map [#629](https://github.com/manucoffin/faster-fixes/issues/629). This note reports facts and the constraints that follow from them. It does not choose a payload shape or a signing scheme.

## How to read this note

- **Scope**: Webhooks by Zapier (Catch Hook, Catch Raw Hook), Make (Custom webhook), n8n (Webhook node), and the webhook and integration docs of BugHerd, Userback and Marker.io.
- **Evidence labels**:
  - No label: stated on a vendor page (help center, docs, API spec). The URL follows the claim.
  - `[code]`: read from the vendor's public source code. Primary, but a reading of code, not a vendor statement.
  - `[community]`: stated by vendor staff or users on the vendor's own forum, not in the documentation. Lower trust.
  - `[inference]`: a conclusion drawn from documented facts, not stated by the vendor.
  - **Unverified**: looked for and not found in a primary source, or the source could not be fetched.
- **Plans and limits change.** Every number below is what the page said on the read date.

## Summary

- **All three receivers accept a `POST` with a JSON body and answer `200` straight away**, before the automation has run. A `2xx` means "queued", never "processed".
- **None requires a handshake, a challenge or a URL verification** when the hook is registered. All three want one sample request to learn the field names, so a "send test event" button matters.
- **None deduplicates deliveries.** A retried delivery runs the automation twice unless the user filters on an event id that sits in the body.
- **Headers are the weak point.** Zapier's parsed Catch Hook exposes no headers. Make exposes them only when an option is turned on. n8n always exposes them. Anything a no-code user needs (event type, event id, timestamp) must be in the body.
- **HMAC verification without code is possible in Make and n8n, not in Zapier.** Make has a built-in HMAC function and n8n a Crypto node, and both can get at the raw body. Zapier needs Catch Raw Hook plus a Code step. Verification has to be optional for the receiver.
- **The smallest size ceiling is Zapier's raw hook at 2 MB**, then Make at 5 MB, Zapier parsed at 10 MB, n8n at 16 MB.
- **A root-level JSON array is the awkward shape**: Zapier runs the Zap once per element. Arrays nested two levels deep are awkward in Zapier too.
- **Competitors**: BugHerd ships native Zapier and Make apps on top of an API-managed generic webhook. Userback ships a generic webhook plus thin native Zapier and Make triggers. Marker.io ships a generic webhook only and documents Zapier and n8n through their catch hooks.

## Zapier (Webhooks by Zapier)

### Methods, content types, parsing

- **Two triggers**: Catch Hook parses the body. Catch Raw Hook leaves the body unparsed "(max 2MB) and also include headers". Both are offered for "GET, PUT or POST". https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks
- **Content types**: "Only valid XML, JSON, or URL-encoded payloads are accepted." https://help.zapier.com/hc/en-us/articles/8496291737485-Troubleshoot-webhooks-in-Zapier
- **Plan**: Webhooks by Zapier is not on the Free plan. It is on Professional, Team and Enterprise. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks
- **Flattening**: "When we parse JSON packets sent to us we flatten nested attributes and place a double underscore between them." A nested `feedback.status` becomes the field `feedback__status`. https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier
- **Recursive parsing**: Zapier also parses JSON or XML found inside string values. The sender can turn that off with the header `X-Recurse-Parse: false`. https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier
- **Root-level array**: "You can send an array of properly formed JSON objects, and Zapier will trigger the Classic Zap once for each object in the array." Wrapping the array in an object gives a single run. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks and https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier
- **Pick off a child key**: the trigger can keep only one key of the body. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks
- **Nested arrays of objects**: `[community]` a Zapier announcement says Catch Hook turns an array of objects into line items and supports only one level of nested array. Deeper structures are handled with Catch Raw Hook and a Code step. The announcement is several years old. https://community.zapier.com/zapier-announcements-10/webhooks-by-zapier-catch-hook-trigger-now-supports-line-items-7171
- **Empty request**: "if a completely empty webhook request is sent to your Classic Zap, it will be ignored." https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier

### Response, retries, deduplication

- **Response**: a live URL returns `200`, and "it's not possible to customize this response". Adding `/silent` to the URL gives an empty body. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks
- **A `200` is not a success signal**: "We always return a success message for all webhooks". Invalid payloads do not start the Zap but still get a success status. https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier and https://help.zapier.com/hc/en-us/articles/8496291737485-Troubleshoot-webhooks-in-Zapier
- **Zap off or deleted**: Zapier returns `404`, which can take "up to several hours" to take effect. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks
- **Rate limits**: `429` above "20,000 requests every 5 minutes per user", or "1,000 requests every 5 minutes per Zap in legacy webhook routes". Under load Zapier "may return a 200 status code but delay webhook processing by several minutes". https://help.zapier.com/hc/en-us/articles/29972220283789-Webhooks-by-Zapier-rate-limits
- **Sender retries**: Zapier asks the sender to "Retry delivery on any step that does not have a 200 status code from Zapier", with exponential backoff. https://help.zapier.com/hc/en-us/articles/29972220283789-Webhooks-by-Zapier-rate-limits
- **Redirects**: Zapier does not follow or issue redirects for hooks. Not a sender concern. https://help.zapier.com/hc/en-us/articles/8496291737485-Troubleshoot-webhooks-in-Zapier
- **Deduplication**: Zapier's deduplication applies to polling triggers. Instant triggers are not deduplicated because "apps only send new data". `[inference]` A retried delivery therefore runs the Zap again. https://help.zapier.com/hc/en-us/articles/8496260269965-How-does-Zapier-deduplication-work
- **Response timeout**: **Unverified**. No documented figure found. Zapier answers on receipt, not after the Zap runs.

### Headers and signature verification

- **Headers**: only Catch Raw Hook is documented as including headers. The parsed Catch Hook is not documented as exposing them. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks
- **HMAC without code**: **not documented**. No built-in step computes an HMAC. `[inference]` Verification needs Catch Raw Hook (raw body and headers) plus a Code by Zapier step, then a Filter.
- **Code by Zapier**: "The standard node.js library and the `fetch` package are included by default", on Node.js 22. The Free plan row allows 1 second of runtime and 10 runs per 60 seconds. https://help.zapier.com/hc/en-us/articles/8496310939021-Use-JavaScript-code-in-Zaps and https://help.zapier.com/hc/en-us/articles/45405528551181-Using-Code-by-Zapier
- **Filters**: paid plans only. https://help.zapier.com/hc/en-us/articles/8496276332557-Add-conditions-to-Zaps-with-filters
- **Raw body fidelity**: `[community]` a user reports that Catch Raw Hook replaces invalid UTF-8 bytes, which breaks HMAC on binary or gzipped bodies. Plain UTF-8 JSON is not affected by that report. https://community.zapier.com/code-webhooks-52/problem-catch-raw-hook-in-zapier-seems-to-mangles-binary-gzipped-http-bodies-not-actually-raw-52079
- **URL as secret**: the hook URL is the only built-in protection. "if you make the URL public [...] anyone who finds it will be able to spam it". https://help.zapier.com/hc/en-us/articles/8496083355661-How-to-get-started-with-Webhooks-by-Zapier

### Handshake and size

- **Handshake**: none documented for Catch Hook. The Zap editor shows the most recent requests sent to the URL as test data. https://help.zapier.com/hc/en-us/articles/8496291737485-Troubleshoot-webhooks-in-Zapier
- **Size**: "The maximum webhook payload size is 10MB for triggers and 2MB for Catch Raw Hook." Above the limit Zapier returns `413`. https://help.zapier.com/hc/en-us/articles/8496288690317-Trigger-Zaps-from-webhooks and https://help.zapier.com/hc/en-us/articles/8496291737485-Troubleshoot-webhooks-in-Zapier

## Make (Custom webhook)

### Methods, content types, parsing

- **Formats**: query string, form data and JSON. The documented examples use `GET` and `POST`. Other methods are not listed. https://apps.make.com/gateway
- **Parsing**: query parameters and body are merged into one bundle. When the same key appears in both, "the query string takes precedence". https://help.make.com/webhooks and https://apps.make.com/gateway
- **Data structure**: Make learns the mappable fields from a sample request sent after the hook is created, and again through "Detect new values". Without a declared data structure, "Make does not validate incoming data". With one, a request that does not match is rejected with `400`. https://apps.make.com/gateway
- **JSON pass-through**: an option that "Passes JSON payloads to subsequent modules in the scenario as a text string" instead of mapped fields. https://apps.make.com/gateway
- **Nested objects and arrays**: **Unverified** for the webhook module specifically. The webhook docs do not describe how nested arrays or a root-level array are exposed. `[inference]` Fields absent from the sample request are not mappable until the structure is detected again, so optional fields that are omitted rather than sent as `null` are awkward.
- **Plan**: no plan restriction is stated for custom webhooks. https://apps.make.com/gateway

### Response, retries, deduplication

- **Default response**: `200` with body `Accepted` when queued, `400` with `Queue is full` when the queue is full, `429` when rate limited. https://help.make.com/webhooks
- **Custom response**: a Webhook response module sets status, body and headers. With that module, a failing scenario returns `500`. "The timeout for sending a response is 180 seconds", after which Make returns `200 Accepted`. https://apps.make.com/gateway
- **Rate limit**: "up to 300 incoming webhook requests per 10 second interval". https://help.make.com/webhooks
- **Queue**: 667 queued items per 10,000 licensed credits, capped at 10,000 items. https://help.make.com/webhooks
- **Expired hook**: a webhook attached to no scenario for more than 5 days is deactivated and returns `410 Gone`. https://help.make.com/webhooks
- **Ordering**: instant webhooks are processed in parallel by default. "Process data in order" makes them sequential. https://help.make.com/webhooks
- **Deduplication**: **not documented**. `[inference]` A retried delivery is queued and processed again.

### Headers and signature verification

- **Headers**: off by default. The "Get request headers" option "Extracts headers data from the webhook request and makes the data available for mapping". `x-make-apikey` is reserved and stripped. https://apps.make.com/gateway
- **HMAC without code**: yes. `sha256(text; [encoding]; [key]; [key encoding])` returns an HMAC when a key is given, with hex (default) or base64 output. `sha1` and `sha512` do the same. https://help.make.com/text-and-binary-functions
- **Documented verification recipe**: the Make Functions app says to map the raw request body and the webhook secret into a SHA256 hash and "compare this value against the signature sent in the webhook headers using a filter". Its modules use zero credits. https://apps.make.com/make-functions
- **Raw body**: `[inference]` the HMAC must be computed over the exact bytes, so the user has to enable JSON pass-through and then parse the string, or the mapped fields no longer match the signed body. `[community]` users report exactly this mismatch with parsed JSON. https://community.make.com/t/hey-is-it-possible-to-create-hmac-signature-using-make-com-functions/71446
- **Other protections**: an IP allowlist (CIDR supported) and an optional API key sent in `x-make-apikey`. https://apps.make.com/gateway

### Handshake and size

- **Handshake**: none documented. The only registration step is the sample request that determines the data structure. https://apps.make.com/gateway
- **Size**: 5 MB (5,242,880 bytes) "regardless of the subscription tier". https://apps.make.com/gateway

## n8n (Webhook node)

### Methods, content types, parsing

- **Methods**: `DELETE`, `GET`, `HEAD`, `PATCH`, `POST`, `PUT`. One method per node unless "Allow Multiple HTTP Methods" is on. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/ and https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/common-issues/
- **Default method is `GET`** `[code]`: `httpMethodsProperty` has `default: 'GET'`, so the user must switch the node to `POST`. https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Webhook/description.ts
- **Content types** `[code]`: JSON, XML (`*/xml`, `*+xml`), `application/x-www-form-urlencoded` and `text/plain` are parsed. Multipart goes to a separate file parser. Other types leave the body empty. `gzip` and `deflate` request bodies are decompressed. https://github.com/n8n-io/n8n/blob/master/packages/cli/src/middlewares/body-parser.ts
- **Output shape**: the request is exposed as `body`, `headers`, `params` and `query`. Nested JSON stays nested and is addressed with expressions, with no flattening. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- **Raw Body option**: makes the node "receive data in a raw format, such as JSON or XML". https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- **Two URLs**: a Test URL that listens for 120 seconds after "Listen for test event", and a Production URL that listens once the workflow is published. They differ in path (`webhook-test` and `webhook`). https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/workflow-development/ and https://docs.n8n.io/hosting/configuration/environment-variables/endpoints/
- **Awkward shapes**: **Unverified**. The docs do not describe how a root-level array is split into items.

### Response, retries, deduplication

- **Respond modes**: Immediately (returns the response code and "Workflow got started"), When Last Node Finishes, Using a Respond to Webhook node, or streaming. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- **Defaults** `[code]`: response mode `onReceived` (Immediately) and response code `200`. https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Webhook/description.ts
- **Respond to Webhook node**: if the workflow ends without running it, n8n returns `200`. If the workflow errors first, n8n returns `500`. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.respondtowebhook/
- **Timeout**: on n8n Cloud, Cloudflare returns `524` when the webhook "doesn't respond within 100 seconds". Only relevant when the user picked a mode that waits for the workflow. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/common-issues/
- **Unregistered hook**: **Unverified** status code when the workflow is unpublished or the test listener has expired.
- **Deduplication**: **not documented** for the Webhook node. `[inference]` A retried delivery starts a new execution.

### Headers and signature verification

- **Headers**: always available under `headers`. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- **HMAC without code**: yes. The Crypto node has an Hmac action with SHA256, SHA384, SHA512 and others, in hex or base64, over a value or a binary file. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.crypto/
- **With code**: on n8n Cloud the Code node can use the `crypto` Node.js module. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.code/
- **Raw body**: `[inference]` the signature must be computed over the raw body, so the user has to turn on Raw Body and feed that to the Crypto node. Re-serializing the parsed `body` is not guaranteed to reproduce the signed bytes.
- **Built-in authentication**: Basic auth, Header auth, JWT auth or none, plus an IP allowlist that answers `403`. `[inference]` Header auth checks a static header value, so a sender that lets the customer add a fixed secret header works with n8n with no extra node. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/

### Handshake and size

- **Handshake**: none documented. The Test URL must be listening when the sample is sent. https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/workflow-development/
- **Size**: 16 MB, configurable on self-hosted instances with `N8N_PAYLOAD_SIZE_MAX` (in MiB). https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/ and https://docs.n8n.io/hosting/configuration/environment-variables/endpoints/

## Comparable feedback tools

### BugHerd: generic webhook through the API, plus native Zapier and Make apps

- **Generic webhook**: created through the API (`POST /api_v2/webhooks.json` with `target_url`, `event` and an optional `project_id`). One subscription per event. Events: `project_create`, `task_create`, `task_update`, `comment`, `task_destroy`. https://docs.bugherd.com/api (spec at https://docs.bugherd.com/api/openapi.yaml)
- **Payload**: a `POST` with a JSON body holding one resource under a single key, for example `{ "task": { ... } }`, with the requester nested one level down. The event type is not in the body. `[inference]` It is implied by which subscription the URL belongs to. https://docs.bugherd.com/api/openapi.yaml
- **Response contract**: "Your server should respond with any `2xx` status code". A `410 Gone` from the endpoint removes the webhook. The webhook resource exposes `success_count`, `error_count` and `last_error_code`. https://docs.bugherd.com/api/openapi.yaml
- **Signing and retries**: **not documented**. The spec mentions no signature, secret or retry policy.
- **A webhook settings screen in the BugHerd UI**: **Unverified**. Only the API is documented.
- **Zapier**: a native app authenticated with the BugHerd API key. Triggers: project created, task created, task created or updated, comment created. Six actions, including create and update a task. https://support.bugherd.com/en/articles/11430530-how-to-use-zapier-with-bugherd
- **Make**: a native app with an API key connection, four Watch triggers (comment added, task created, task deleted, task updated) and actions. https://apps.make.com/bugherd
- **n8n**: no dedicated node. n8n's own page points to the generic HTTP Request node. https://n8n.io/integrations/bugherd/

### Userback: generic webhook, plus thin native Zapier and Make triggers

- **Generic webhook**: configured in the UI under the Integrations page of a site, with a built-in Test feature. "Webhooks require the Business Plus plan or higher." https://docs.userback.io/docs/webhooks
- **Events**: twelve, such as `feedback.create`, `feedback_status.update`, `feedback_assignee.update`, `feedback_comment.create`, `feedback.remove`. https://docs.userback.io/docs/webhooks
- **Payload**: an envelope with `action` (`create`, `update`, `remove`), `type`, `data`, `timestamp` and `url`. `data` is mostly flat, with a nested `assignee` object and arrays for `screenshot` and `comments`. https://docs.userback.io/docs/webhooks
- **Headers**: `Content-Type: application/json; charset=utf-8`, `User-Agent: Userback-Webhook`, `X-Userback-Event`, `X-Userback-Timestamp`. https://docs.userback.io/docs/webhooks
- **Signing, retries, expected response**: **not documented**.
- **Zapier**: a native Userback app with a single trigger, "New Feedback Is Created", and no actions. https://zapier.com/apps/userback/integrations
- **Make**: a Userback app with a single "Watch New Feedback" trigger. It is the generic webhook underneath: the user copies the URL from Make and pastes it into Userback's Integrations > Webhooks. https://apps.make.com/userback
- **n8n**: **Unverified**. No Userback node or guide found in n8n's or Userback's docs.
- **Userback's own Zapier help article**: **Unverified**. The help center host could not be reached on the read date.

### Marker.io: generic webhook only

- **Generic webhook**: configured in Workspace Settings > Webhooks with a name, URL, events and projects. Business plan. https://help.marker.io/en/articles/3738778-webhook-notifications
- **Events**: `issue.created`, `issue.updated`, `issue.deleted`, `issue.status_updated`, `issue.assignee_updated`, `comment.created`, `comment.deleted`. https://help.marker.io/en/articles/3738778-webhook-notifications
- **Payload**: a `POST` with an envelope of `type`, `webhookId`, `webhookTimestamp` (UNIX milliseconds) and `data`. Update events add `updatedFrom` with the previous values. https://help.marker.io/en/articles/3738778-webhook-notifications
- **Signing**: `X-Hub-Signature-256: sha256=<hex digest>`, an HMAC SHA-256 of the raw request body with the webhook secret. The secret can be regenerated, which invalidates the old one at once. https://help.marker.io/en/articles/3738778-webhook-notifications
- **Response contract**: the endpoint must return `200 OK` within 30 seconds. Retry policy: **not documented**. https://help.marker.io/en/articles/3738778-webhook-notifications
- **Test event**: a sample `issue.created` is sent when the webhook is created, and "Send sample webhook" resends one. https://help.marker.io/en/articles/3738778-webhook-notifications
- **Zapier**: no native app. The official guide uses Webhooks by Zapier with Catch Hook and the pasted URL. https://help.marker.io/en/articles/3692677-how-to-connect-marker-io-to-zapier-using-webhooks-integration
- **n8n**: through the generic Webhook node. Marker.io publishes n8n templates that start from it. https://n8n.io/workflows/7390-automate-markerio-issues-to-zendesk-support-tickets-with-full-technical-context/
- **Make**: **Unverified**. No Marker.io guide or Make app found.

## Constraints that follow

These are inferences from the facts above, offered to the decision tickets.

### Payload shape

- **Send `POST` with `Content-Type: application/json`, UTF-8, uncompressed.** It is the one combination all three parse. n8n users must be told to switch the node from `GET` to `POST`.
- **The root must be a single JSON object, one event per request.** A root-level array makes Zapier run once per element, and batching breaks the "one delivery, one run" model.
- **Put event type, event id and timestamp in the body**, even if they are also sent as headers. Zapier's parsed hook exposes no headers and Make hides them by default. The event id in the body is also the only way a no-code user can deduplicate.
- **Keep nesting shallow and avoid arrays of objects that contain arrays.** Zapier flattens nested keys to `a__b__c` names and handles one level of array. Scalars and one-level objects map cleanly everywhere.
- **Avoid double underscores in key names** since Zapier uses them as the nesting separator.
- **Keep the same keys on every delivery of an event type, sending `null` rather than omitting a field.** Zapier, Make and n8n learn the mappable fields from one sample.
- **Do not embed serialized JSON or XML inside string fields**, or send `X-Recurse-Parse: false`, because Zapier parses such strings recursively.
- **Stay well under 2 MB per delivery.** That is the lowest ceiling (Zapier Catch Raw Hook), and Make stops at 5 MB. Reference large assets by URL.
- **Offer a "send test event" action** with a realistic, fully populated payload. All three need a sample before fields can be mapped, and n8n's test listener only lasts 120 seconds.

### Delivery

- **Treat any `2xx` as delivered and nothing more.** All three acknowledge before running the automation, and Zapier returns a success for payloads it then ignores.
- **Treat `410 Gone` as a signal that the endpoint is gone** (Make returns it for an expired hook, and BugHerd removes the webhook on it). Zapier returns `404` for a Zap that is off, which may be temporary.
- **Retry `429` and `5xx` with backoff.** Zapier asks for exponential backoff, Make returns `429` and `400 Queue is full` under load.
- **Do not follow redirects and do not expect a response body.** Bodies differ per product and carry no contract.
- **Retries will produce duplicate runs.** No receiver deduplicates, so the event id must be stable across retries of the same event.
- **No handshake is needed at registration.** A challenge-response verification would break all three catch hooks, since none can answer one without extra configuration.

### Signing

- **Verification must be optional for the receiver.** Zapier's parsed Catch Hook cannot see the signature header at all, so a scheme that only fails closed on the receiver side still works there, unverified.
- **Sign the exact raw body bytes with HMAC SHA-256 and send a hex digest.** Make's `sha256()` and n8n's Crypto node both produce hex HMAC SHA-256 from a text secret without code. Marker.io uses the same construction (`sha256=<hex>`).
- **A signed string that needs concatenation (for example timestamp plus body) is still feasible** in Make and n8n expressions, but each extra step costs the no-code user. The raw body must be reachable: JSON pass-through in Make, Raw Body in n8n, Catch Raw Hook in Zapier.
- **The secret should be usable as a plain text key.** Make defaults the key encoding to text and n8n takes a string secret. A key that must be base64-decoded first is harder in Make.
- **Zapier needs a paid plan and a Code step to verify**, with the 2 MB raw limit. For Zapier users the practical protection is the secret hook URL.
- **A customer-defined static header is a cheap complement.** n8n's Header auth and Make's `x-make-apikey` both check a fixed header value with no extra step. Whether to offer custom headers is a separate decision.
