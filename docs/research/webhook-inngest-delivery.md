# Can Inngest v4 carry webhook delivery, and with which mechanisms

> Research for [#636](https://github.com/manucoffin/faster-fixes/issues/636), part of the map [#629 Outbound webhooks v1](https://github.com/manucoffin/faster-fixes/issues/629). Pages read on 2026-12-03. Installed SDK: `inngest ^4.2.4` (`apps/web/package.json`). Self-hosted server image pinned in `docker-compose.yml`: `inngest/inngest:v1.51.0`.

This note reports facts and ends with a recommendation. It does not decide for the team.

**How the sources were read.** Inngest documentation pages were read as the site's own Markdown (`https://www.inngest.com/docs-markdown/...`, the same content as `https://www.inngest.com/docs/...`). Two files of the Inngest server source were read raw from the `main` branch of `inngest/inngest`: they describe the current server, not necessarily the pinned `v1.51.0` image. The pricing page and the REST API pages were read through a fetch tool that returns extracts. Anything not found on a primary page is marked **UNVERIFIED** and listed again at the end. Lines marked _Inference_ are reasoning from the cited facts, not statements of the documentation. Nothing was measured: no function was run.

## Summary

- **Yes, Inngest v4 can carry webhook delivery.** Retries, fan-out, per-endpoint limits, failure hooks and multi-day waits all exist as documented primitives, on the cloud and self-hosted.
- **Retries**: at most 20 retries per step (21 attempts). The default backoff is a fixed table from 15 seconds to 2 hours. `RetryAfterError` sets the delay of each next attempt, capped at 24 hours by the server. A `step.sleep` loop gives a fully custom schedule with no attempt cap, at two steps per attempt.
- **Fan-out**: one function per delivery, started with `step.sendEvent` (up to 5,000 events per call), is the documented fit. `step.invoke` is for when the parent needs the result. A loop of steps in one run cannot have a per-endpoint concurrency key.
- **Per-endpoint isolation**: `concurrency` and `throttle` both accept a key evaluated on the triggering event, so `event.data.endpointId` works. **Strict ordering per endpoint is not available**: ordering is best-effort FIFO and retries break it.
- **Limits**: event 256 KiB on the Free plan (3 MiB on Pro), step return 4 MiB, run state 32 MiB. Each attempt is its own HTTP request to `/api/inngest`, so `maxDuration 60` bounds one attempt, not the delivery.
- **Failure handling**: `onFailure` fires once per run after retries are exhausted and receives the original event, enough to count consecutive failures per endpoint.
- **Attempt history**: Inngest keeps traces 24 hours (Free) to 14 days (Business) and exposes them through an environment-wide REST API. A customer-facing delivery log needs its own table.
- **Self-hosted**: same SDK features, no plan quotas documented, history never purged automatically, single-node mode labelled beta.

## Retries

**Maximum attempts.** "The default is four retries after the initial attempt. Set `retries` on the function to change that count; `retries: 0` disables retries. TypeScript SDK v4 accepts values from 0 to 20." ([Retries](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/retries)). The server source agrees: `MaxRetries = 20` ([consts.go](https://github.com/inngest/inngest/blob/main/pkg/consts/consts.go)).

**The count is per step.** "Each `step.run()` has its own retry counter, so one failing step does not restart earlier completed steps." An error thrown outside a step retries the function ([Retries](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/retries)).

**Default backoff.** The docs say "Inngest uses backoff with jitter by default" and the TypeScript reference links the table in the server source ([Errors reference](https://www.inngest.com/docs/reference/typescript/functions/errors)). The table is: 15s, 30s, 1m, 2m, 5m, 10m, 20m, 40m, 1h, 2h, then 2h for every further attempt, plus 0 to 30 seconds of jitter ([backoff.go](https://github.com/inngest/inngest/blob/main/pkg/backoff/backoff.go)).

- _Inference_: summing the table, the default 4 retries span about 4 to 9 minutes, and 20 retries span about 24 to 26 hours. The range depends on whether the first retry reads the first or the second entry of the table, which was not checked in the executor. **UNVERIFIED**.
- The backoff table cannot be configured per function: `createFunction` exposes only `retries` ([Create function reference](https://www.inngest.com/docs/reference/typescript/functions/create)).

**Custom delay per attempt: `RetryAfterError`.** "Throw `RetryAfterError` when a rate limit or temporary condition provides a useful delay. The second argument accepts milliseconds, a duration string such as `"30s"`, or a `Date`." ([Inngest errors](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/inngest-errors)). The handler receives a zero-indexed `attempt` that "increases with retries, and resets after a successful step" ([Retries](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/retries)), so the delay can be chosen from the attempt number.

- The server caps a retry delay: "`MaxRetryDuration` is the furthest a retry can be scheduled. If retries are scheduled further than now plus this duration, the retry duration will automatically be lowered to this value", set to 24 hours, with a minimum of 1 second ([consts.go](https://github.com/inngest/inngest/blob/main/pkg/consts/consts.go)).
- _Inference_: a schedule spanning hours or days is possible with `RetryAfterError` alone, within 20 retries and 24 hours between two attempts. For example 1m, 5m, 30m, 2h, 6h, 12h, 24h, 24h reaches three days in 8 retries.
- `RetryAfterError` also honours a receiver's `Retry-After` header: "If that service supplies a valid `Retry-After` value, pass an appropriate duration or time" ([Inngest errors](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/inngest-errors)).

**Custom schedule: `step.sleep` loop.** A step can sleep "up to 1 year", within the plan's maximum run length, which includes sleeps: 30 days on Free, 90 days on Pro ([Limits](https://www.inngest.com/docs/durable-execution/limits)). "Your code does not keep running during the delay" and "Sleeping runs do not count toward account or function concurrency limits" ([step.sleep](https://www.inngest.com/docs/durable-execution/primitives/step-sleep)).

- _Inference_: a loop of "attempt step, then sleep step" gives any schedule and any attempt count. The attempt step must return the outcome instead of throwing, or set `retries: 0`, so Inngest's own retries do not multiply the attempts. A run is limited to 1,000 steps ([Limits](https://www.inngest.com/docs/durable-execution/limits)), which is far above any delivery schedule.

**Stopping early.** `NonRetriableError` "bypasses remaining retries for the function or step where you throw it" ([Inngest errors](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/inngest-errors)). `cancelOn` defines "events that can be used to cancel a running or sleeping function", matched on a field such as `data.userId` ([Create function reference](https://www.inngest.com/docs/reference/typescript/functions/create)). _Inference_: an event emitted when an endpoint is disabled or deleted can cancel its pending retries.

**Cost in steps and runs.** "An **execution** is one function run or one step execution. A function run with five steps uses six executions." ([Limits](https://www.inngest.com/docs/durable-execution/limits)). The pricing page states the same and gives executions as runs x (steps + 1) ([Pricing](https://www.inngest.com/pricing)).

- _Inference_: a delivery that succeeds first time costs 2 executions with one step, or 1 with the HTTP call in the function body. With a sleep loop, each further attempt adds one attempt step and one sleep step.
- Whether a retried attempt of the same step is billed as a new execution, and whether a `step.sleep` is billed as a step execution, is not stated on the limits or pricing page. **UNVERIFIED**.

**Side effects.** "A retry can call an external API again when the first call succeeded but its response was lost" ([Retries](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/retries)). _Inference_: delivery is at-least-once whatever the mechanism, so the payload needs a stable delivery identifier the receiver can deduplicate on.

## Fan-out: one internal event to N endpoints

**`step.sendEvent`, one function run per delivery.** The fan-out pattern: "Each function keeps its own retries and trace, so a failure in one does not stop the other" ([Fan-out](https://www.inngest.com/docs/durable-execution/guides-and-advanced/patterns/fan-out)). `step.sendEvent` accepts an array and is the documented way to send from inside a function: "Use this instead of `inngest.send()` to ensure reliable event delivery from within functions" ([step.sendEvent reference](https://www.inngest.com/docs/reference/typescript/functions/step-send-event)). One call accepts up to 5,000 events ([Limits](https://www.inngest.com/docs/durable-execution/limits)).

- _Inference_: a first function triggered by `feedback/created` or `feedback/status-changed` reads the matching endpoints and sends one delivery event per endpoint. A second function, triggered by that delivery event, makes the HTTP call. Each delivery then has its own retries, its own `onFailure`, and an event carrying the endpoint id for concurrency keys.
- An event `id` deduplicates: "Inngest uses it to avoid starting functions again for a duplicate event received within 24 hours" ([Idempotency](https://www.inngest.com/docs/durable-execution/guides-and-advanced/idempotency)). _Inference_: a delivery id as event `id` guards the fan-out step against a double send.

**`step.invoke`.** It "starts another Inngest function and waits for its result". The docs give the rule: "Use `step.sendEvent` when the parent needs to trigger work but does not need the other function's result." If the child exhausts its retries, "`step.invoke()` throws a `NonRetriableError` in the parent", and "A timed-out child keeps running" ([step.invoke](https://www.inngest.com/docs/durable-execution/primitives/step-invoke)). The default invoke timeout is 1 year ([step.invoke reference](https://www.inngest.com/docs/reference/typescript/functions/step-invoke)).

- _Inference_: `step.invoke` keeps the parent run open for as long as the slowest delivery retries, and adds error handling in the parent, for a result the fan-out does not need.

**A loop of steps in one run.** Possible, each `step.run` has its own retries, but:

- Concurrency and throttle keys are evaluated "against the triggering event" ([Throttling](https://www.inngest.com/docs/durable-execution/flow-control/throttling)), so a run looping over endpoints cannot be limited per endpoint. The docs' answer to a per-step limit is a separate function: "extract the step into a new function with its own concurrency controls, and invoke the new function using step.invoke" ([Concurrency](https://www.inngest.com/docs/durable-execution/flow-control/concurrency)).
- A step that exhausts its retries "throws a `StepError` into the function" and "If you do not catch it, the function fails" ([Inngest errors](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/inngest-errors)): one dead endpoint fails the run for the others unless every step is caught.
- Parallel steps leave checkpointing: "When a function branches into parallel steps, execution switches to standard orchestration" ([Checkpointing](https://www.inngest.com/docs/durable-execution/guides-and-advanced/checkpointing)).
- All step outputs share the 32 MiB run state and the 1,000-step limit ([Limits](https://www.inngest.com/docs/durable-execution/limits)).

## Per-endpoint concurrency, throttling and ordering

**Concurrency key.** "Add a `key` expression to apply the limit separately to each evaluated value". The key is a CEL expression over the triggering event. "A function can have **up to two** concurrency constraints", and a scope of `fn` (default), `env` or `account` ([Concurrency](https://www.inngest.com/docs/durable-execution/flow-control/concurrency)). The repo already uses this form: `concurrency: { key: "event.data.feedbackId", limit: 1 }` in `notify-slack-feedback-created.inngest.ts`.

- Concurrency counts executing steps, not runs: "`step.sleep()`, `step.sleepUntil()`, `step.waitForEvent()`, and `step.invoke()` do not use a slot while they wait" ([Concurrency](https://www.inngest.com/docs/durable-execution/flow-control/concurrency)).
- _Inference_: with `{ key: "event.data.endpointId", limit: 1 }`, a slow receiver holds at most one executing step at a time, for the duration of the HTTP timeout. A run waiting for its next retry holds nothing. The second constraint is free for a per-Organization or a global ceiling.
- The plan sets the ceiling on executing steps for the whole account: 5 on Free, 100 on Pro ([Limits](https://www.inngest.com/docs/durable-execution/limits)). _Inference_: on the Free plan, five slow receivers at once occupy every slot of the account, existing Integration functions included, until their HTTP timeouts fire. A short timeout on the outbound request is the lever.

**Throttle key.** `throttle` takes `limit`, `period` (1 second to 7 days), `burst` and an optional `key`; "When the throttle has no capacity, the run waits in the queue; it is not discarded". "Throttling limits **new run starts**, not the steps inside a run" ([Throttling](https://www.inngest.com/docs/durable-execution/flow-control/throttling)). Concurrency and throttle can share the same key on one function ([Multi-tenancy](https://www.inngest.com/docs/durable-execution/flow-control/multi-tenancy)). `rateLimit` is the wrong tool: it "skips excess triggers" ([Flow control](https://www.inngest.com/docs/durable-execution/flow-control)).

**Does one endpoint's backlog delay others?** The documentation is not consistent:

- Multi-tenancy page: "A backlog for tenant A does not consume tenant B's per-key limit", but "In a single first-in, first-out queue, B's item can sit behind A's backlog even though B has available capacity", and the fix, key-queue scheduling, "is currently available to Enterprise customers on request" ([Multi-tenancy](https://www.inngest.com/docs/durable-execution/flow-control/multi-tenancy)).
- Concurrency page: "Inngest generally prioritizes older work within a key while preventing one key's backlog from blocking other keys" ([Concurrency](https://www.inngest.com/docs/durable-execution/flow-control/concurrency)).
- So per-key limits are certain; freedom from head-of-line delay behind a large backlog on a non-Enterprise plan or self-hosted is **UNVERIFIED**. `timeouts.start` cancels runs queued too long ([Timeouts](https://www.inngest.com/docs/durable-execution/guides-and-advanced/cancellation/timeouts)).

**Ordering per endpoint.** Not guaranteed:

- "Within a function and key, Inngest selects queued work in best-effort FIFO order. Retries can affect that order." ([Concurrency](https://www.inngest.com/docs/durable-execution/flow-control/concurrency)).
- A limit of 1 per key "does not guarantee that whole imports run one after another", because "A waiting step in one import does not reserve that customer's slot" ([Concurrency](https://www.inngest.com/docs/durable-execution/flow-control/concurrency)).
- `singleton` is run-level but does not queue: its modes are `skip` ("Inngest skips the new run") and `cancel` ("Inngest cancels the active run") ([Singleton](https://www.inngest.com/docs/durable-execution/flow-control/singleton)). Both drop a delivery.
- _Inference_: while a failed delivery waits hours for its retry, later deliveries to the same endpoint go through. Keeping order would mean blocking an endpoint's queue behind its oldest failure, which no Inngest primitive does; it would need an own per-endpoint queue. The usual answer is a timestamp or sequence in the payload so the receiver can order.

## Limits that matter

| Limit                            | Value                                                           | Source                                                                                                      |
| -------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Event size                       | 256 KiB Free, 3 MiB Pro and Business                            | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Step return                      | 4 MiB                                                           | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Run state (events, steps, return) | 32 MiB                                                          | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Steps per run                    | 1,000                                                           | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Events per send                  | 5,000                                                           | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Step timeout                     | 2 hours, "subject to the function host's shorter timeout"       | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Run length, sleeps included      | 30 days Free, 90 days Pro, 366 days Business                    | [Limits](https://www.inngest.com/docs/durable-execution/limits)                                             |
| Vercel request payload           | 4 MB to 4.5 MB                                                  | [Provider limits](https://www.inngest.com/docs/durable-execution/deploying-functions/platforms/provider-limits) |

**Payload size.** The docs advise: "Return only the data later work needs; for example, return a record ID instead of an entire record" ([step.run](https://www.inngest.com/docs/durable-execution/primitives/step-run)). The repo's events already carry ids only (`apps/web/src/server/inngest/events.ts`).

- _Inference_: a delivery event carrying only ids stays far below 256 KiB whatever the size of the Diagnostic Trail. The payload is then built or loaded inside the step and sent, and the step returns a small outcome (status code, duration), not the receiver's response body.
- _Inference_: building the payload at attempt time means a retry hours later serializes the Feedback as it is then, not as it was at the event. If the delivery must be a snapshot, the payload has to be stored by Faster Fixes at fan-out time (own table or storage), since an event cannot hold it on the Free plan beyond 256 KiB.

**Run duration against `maxDuration 60` and `checkpointing.maxRuntime 50s`.**

- Steps do not keep a process alive between them: with a sleep, "Inngest schedules the next execution when the sleep ends. Your code does not keep running during the delay" ([step.sleep](https://www.inngest.com/docs/durable-execution/primitives/step-sleep)). A retry is a new execution: "If a step fails and needs to retry, the execution engine falls back to standard orchestration" ([Checkpointing](https://www.inngest.com/docs/durable-execution/guides-and-advanced/checkpointing)).
- `maxRuntime` is "The maximum amount of time the function should continuously execute and checkpoint steps before returning the request response" ([Checkpointing](https://www.inngest.com/docs/durable-execution/guides-and-advanced/checkpointing)).
- _Inference_: the 60 seconds bound one request to `/api/inngest`, so one delivery attempt, never the whole delivery with its retries. The outbound HTTP call needs its own timeout well below the remaining budget.
- Vercel guidance: "you should set checkpointing's maxRuntime option to 20-40% below your maxDuration setting" ([Vercel](https://www.inngest.com/docs/durable-execution/deploying-functions/platforms/vercel)). The repo sits at 50s of 60s, about 17% below. _Inference_: a step that starts just before the 50th second has about 10 seconds before the host kills the request, so an outbound timeout of 10 seconds or more can be cut off; the killed attempt is then retried by Inngest. A delivery function with a single step avoids the case, since its step starts at the beginning of the request.

**Plan quotas on Inngest Cloud** ([Limits](https://www.inngest.com/docs/durable-execution/limits), [Pricing](https://www.inngest.com/pricing)):

| Measure               | Free     | Pro ($99/mo)                   | Business ($499/mo) |
| --------------------- | -------- | ------------------------------ | ------------------ |
| Executions per month  | 50,000   | 1 million, then $50 per million | 10 million         |
| Events per month      | 500,000  | 5 million                      | 50 million         |
| Concurrent steps      | 5        | 100                            | 500                |
| Queue depth           | 100,000  | 1 million                      | 10 million         |
| Trace and log history | 24 hours | 7 days                         | 14 days            |

- On the Free plan there is no metered overage: execution pauses at the quota ([Pricing](https://www.inngest.com/pricing), read through an extract).
- _Inference_: with the fan-out above, one Feedback event delivered first time to N endpoints costs about 2 executions for the fan-out run plus 2 per endpoint, and N delivery events.

## Failure handling

**`onFailure`.** "TypeScript v4 accepts `onFailure` in the function configuration". It runs "only when this Inngest function fails after all retries have been attempted" ([Create function reference](https://www.inngest.com/docs/reference/typescript/functions/create)). "The failure handler is a separate Inngest function. Its `event` is the `inngest/function.failed` system event, and `event.data.run_id` identifies the original failed run." It "respond[s] to final failure, not every transient attempt" ([Failure handlers](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/failure-handlers)).

**The payload.** `inngest/function.failed` carries `data.error` (message, name, stack), `data.event` (the failed function's original event), `data.function_id` and `data.run_id` ([inngest/function.failed](https://www.inngest.com/docs/reference/system-events/inngest-function-failed)). A function can also trigger on `inngest/function.failed` for the whole environment ([Failure handlers](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/failure-handlers)).

**Constraints.** "Custom error subclasses become ordinary `Error` objects, so do not use `instanceof` there", and "Make alerts and compensation idempotent because their handler is a separate function" ([Failure handlers](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/failure-handlers)).

- _Inference_: with one run per delivery, `onFailure` reads the endpoint id from `event.data.event.data`, increments a consecutive-failure counter on the endpoint row in a step, and disables the endpoint at the threshold. The delivery function resets the counter on success. The counter lives in the Faster Fixes database: Inngest holds no per-key failure count.
- _Inference_: "consecutive failures" then counts failed deliveries (each after all its attempts), not failed attempts. Counting attempts needs the write inside the attempt step.
- _Inference_: with a sleep loop that catches its own failures, the run never fails, so `onFailure` does not fire and the same bookkeeping sits at the end of the loop. `onFailure` stays useful for bugs and timeouts.
- An exhausted step can also be caught in the function: "Use `try`/`catch` around that step to run a fallback or compensation step" ([Inngest errors](https://www.inngest.com/docs/durable-execution/guides-and-advanced/error-handling/inngest-errors)).

## Recording a delivery attempt history

**What Inngest records.** "Each trace shows step timing, queue delays, retry attempts, and input and output data" and "Retry attempts appear as separate spans" ([Traces](https://www.inngest.com/docs/platform-and-operations/traces)). Runs are searchable by event field and output in the dashboard ([Inspect events and runs](https://www.inngest.com/docs/platform-and-operations/inspect-events-and-runs)). Insights offers SQL over events, runs and steps in the dashboard, "with a few-minute lag" ([Insights](https://www.inngest.com/docs/platform-and-operations/insights)).

**The API.** The REST API lists "List event function runs", "Get a function run" (v1), and "List runs for a function", "Get event runs", "Get function trace: Fetches the trace tree for a single function run" (v2) ([REST API index](https://api-docs.inngest.com/llms.txt)). Authentication is a bearer token: an API key (v2 only) or the environment's signing key ([Authentication](https://api-docs.inngest.com/authentication), read through an extract). The fields of the trace response were not shown on the page read. **UNVERIFIED**.

**Why it does not make a customer-facing log.**

- Retention: 24 hours on Free, 7 days on Pro, 14 days on Business ([Limits](https://www.inngest.com/docs/durable-execution/limits)).
- The API is scoped to an Inngest environment and authenticated with the instance's signing key; no per-Organization filter is documented. _Inference_: every read would be proxied and filtered by Faster Fixes, by event data.
- What a span stores is the step's input and output: the HTTP status, response excerpt and duration appear only if the step returns or throws them.
- _Inference_: an own table, written inside the attempt step (one row per attempt, unique on delivery id and attempt number so a replayed step does not duplicate it), is the only form that survives plan retention, is scoped to an Organization, and behaves the same on the cloud and self-hosted. Inngest's run id can be stored on the row for support.

## What differs when Inngest is self-hosted

The repo self-hosts with `inngest start --sdk-url http://app:3000/api/inngest --sqlite-dir /var/lib/inngest` on a named volume (`docker-compose.yml`).

- **Features.** Checkpointing is supported on "Self-hosted Inngest" ([Checkpointing](https://www.inngest.com/docs/durable-execution/guides-and-advanced/checkpointing)). The queue is described as built for "concurrency, throttling, prioritization, debouncing, rate limiting" ([Self-hosting](https://www.inngest.com/docs/self-hosting)). No page lists a flow-control or retry feature as cloud-only, apart from key-queue scheduling (Enterprise). A feature-by-feature parity statement was not found. **UNVERIFIED**. The docs say: "Confirm the Inngest server version and feature support before a production rollout" ([Self-host Inngest](https://www.inngest.com/docs/platform-and-operations/self-host-inngest)).
- **Quotas.** The plan table is introduced with "These limits and included monthly allowances apply to Inngest Cloud" ([Limits](https://www.inngest.com/docs/durable-execution/limits)). No execution quota, concurrent-step plan cap or history window is documented for a self-hosted server. Throughput is bounded by `--queue-workers` ("Number of executor workers to execute steps from the queue (default: 100)") ([Self-hosting](https://www.inngest.com/docs/self-hosting)).
- **Sizes.** The server source sets a default maximum event size of 512 KB, an absolute maximum of 3 MB, step output 4 MB and run state 32 MB ([consts.go](https://github.com/inngest/inngest/blob/main/pkg/consts/consts.go)). Which event limit the pinned `v1.51.0` applies, and whether it can be configured, was not checked. **UNVERIFIED**.
- **Backoff.** `inngest start` has `--retry-interval`: "Retry interval in seconds for linear backoff when retrying functions - must be 1 or above (default: 0)" ([Self-hosting](https://www.inngest.com/docs/self-hosting)). _Inference_: an operator who sets it replaces the backoff table for every function, so a schedule that relies on the default table would change on that instance. A schedule set by `RetryAfterError` or `step.sleep` does not depend on it. That `--retry-interval` leaves `RetryAfterError` delays untouched is **UNVERIFIED**.
- **Durability of long waits.** Without external services the server uses "an in-memory Redis server for the queue and state store" and "Queue and state store snapshots are periodically saved to the SQLite database, including prior to shutdown" ([Self-hosting](https://www.inngest.com/docs/self-hosting)). _Inference_: a delivery waiting days for a retry lives in that state; a crash between two snapshots can lose recent queue changes. The snapshot interval was not found. **UNVERIFIED**. External Redis and Postgres are supported through `--redis-uri` and `--postgres-uri`.
- **History.** "PostgreSQL rows for events, runs, and traces are not automatically removed; plan retention and cleanup" ([Self-host Inngest](https://www.inngest.com/docs/platform-and-operations/self-host-inngest)). History is kept longer than on the cloud but grows without bound, and event payloads are stored in it.
- **API and dashboard.** Port `8288` "serves the Event API and platform API" and the dashboard; authentication uses the signing key configured on the server ([Self-host Inngest](https://www.inngest.com/docs/platform-and-operations/self-host-inngest), [Authentication](https://api-docs.inngest.com/authentication)). The repo binds the port to `127.0.0.1` only.
- **Host timeout.** `maxDuration` is a Vercel setting; on a self-hosted Node server the step ceiling is Inngest's 2 hours ([Limits](https://www.inngest.com/docs/durable-execution/limits)). `checkpointing.maxRuntime: "50s"` still applies, as it is set on the client. _Inference_: nothing breaks, the outbound timeout simply remains the only bound on an attempt.
- **Support.** "The current `inngest start` help labels its single-node mode beta" and "The public guide does not guarantee direct support for self-hosted instances" ([Self-host Inngest](https://www.inngest.com/docs/platform-and-operations/self-host-inngest)).

## Recommendation

Facts above; this part is opinion.

1. **Fan out with `step.sendEvent`, one delivery function run per endpoint**, events carrying ids only, the delivery id as event `id`.
2. **Schedule retries explicitly**, not with the default table: either `RetryAfterError` with a delay chosen from `attempt` (simplest, at most 20 retries, 24 hours between two), or a `step.sleep` loop (any schedule, and the run does not "fail" between attempts). Both behave the same on the cloud and self-hosted, unlike the default table, which `--retry-interval` can replace.
3. **Key `concurrency` on the endpoint id with limit 1**, keep the second constraint for a global or per-Organization ceiling, and give the outbound request a short timeout: on the Free plan the account has 5 concurrent steps in total.
4. **Do not promise ordering.** Put a timestamp and a delivery id in the payload.
5. **Keep the delivery log and the consecutive-failure counter in the Faster Fixes database**, written inside the attempt step and in `onFailure`. Use Inngest's traces for debugging only.
6. **Decide whether the payload is a snapshot** before choosing where it is built: this is the one point where Inngest's event size limit shapes the design.

## Unverified

- Whether the first retry waits 15 or 30 seconds (which entry of the backoff table the first retry reads).
- Whether a retried attempt of a step, and a `step.sleep`, are billed as executions.
- Whether a large backlog on one key can delay other keys without Enterprise key-queue scheduling.
- The response fields of the v2 function trace endpoint.
- Feature parity of the pinned self-hosted image `v1.51.0` with the cloud, its effective event size limit, and its snapshot interval for the in-memory queue.
- Whether `--retry-interval` affects delays set by `RetryAfterError`.
- The server source was read on `main`, not at the tag of the pinned image.
