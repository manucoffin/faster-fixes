# @fasterfixes/mcp

## 1.0.0

### Major Changes

- [#989](https://github.com/manucoffin/faster-fixes/pull/989) [`7bcab0f`](https://github.com/manucoffin/faster-fixes/commit/7bcab0f7c3eaf910533881d61d9eedb67f5a52a5) Thanks [@manucoffin](https://github.com/manucoffin)! - `@fasterfixes/mcp` becomes a stdio bridge to the MCP server of the Faster Fixes instance, at `/api/mcp`. It defines no tool of its own: it relays the instance's tools, calls and instructions, so a token with more scopes sees more tools (Replies, Internal notes, Projects, Reviewers, Members) with no new release. A client that speaks HTTP can connect to `/api/mcp` directly and install nothing.

  An unchanged 0.x configuration keeps working and shows the same five tool names. What changes:
  - Node 20 or later is required.
  - `FASTER_FIXES_PROJECT` is optional. When set, an `id` or a `proj_` public ID, it is the default Project, and a call can still name another one. Without it, the tools cover every Project the token covers.
  - Lists come in pages of 20, ending with a sentence that gives the next cursor.
  - The instance must serve `/api/mcp`. The cloud does. A self-hosted instance that answers `404` stops the bridge at start with a sentence: upgrade the instance, or stay on `@fasterfixes/mcp` 0.x.
  - The bridge also stops at start when `FASTER_FIXES_TOKEN` is missing or refused (`401`). Any other failure to reach the instance is reported on the call that met it, and the next call tries again.

### Patch Changes

- [#989](https://github.com/manucoffin/faster-fixes/pull/989) [`8262ea3`](https://github.com/manucoffin/faster-fixes/commit/8262ea3f7af5a0aa7410963d440af859e9e950c4) Thanks [@manucoffin](https://github.com/manucoffin)! - The error messages and the README now send you to the API keys page to create a token: the dashboard moved API tokens out of Integrations.

## 0.3.1

### Patch Changes

- [#713](https://github.com/manucoffin/faster-fixes/pull/713) [`8ebabee`](https://github.com/manucoffin/faster-fixes/commit/8ebabee60a001c7f585656eb3f7440d6f56dff43) Thanks [@manucoffin](https://github.com/manucoffin)! - The README calls the credential an API token, the name the dashboard and docs now use, and says where to create it: Integrations → API tokens → Create token. Existing tokens and `FASTER_FIXES_TOKEN` configurations keep working unchanged. No code change.

## 0.3.0

### Minor Changes

- [#627](https://github.com/manucoffin/faster-fixes/pull/627) [`cfe57cd`](https://github.com/manucoffin/faster-fixes/commit/cfe57cd31cbd725363e132991ed929724f539686) Thanks [@manucoffin](https://github.com/manucoffin)! - `get_feedback` and `list_feedbacks` describe the narrated Recording, where the Reviewer spoke while browsing. `list_feedbacks` lists it with the first sentence said and no console or network logs; `get_feedback` returns its Timeline with each sentence of the transcript at its instant, and the whole transcript under "What's wrong" after the note. When the transcript is still pending, the document says so: call `get_feedback` again a minute later. `FeedbackRecordingJson` gains `form` and `transcript`, with the new `RecordingForm`, `RecordingTranscriptJson` and `TranscriptSentenceJson` types. `ListFeedbacksJsonResponse` lists `ListedFeedbackJson` items, which carry a `recording` summary typed `FeedbackRecordingSummaryJson`. The Diagnostic Trail gains `count` on a console entry and `leftOut`, matching what the agent API returns.

## 0.2.0

### Minor Changes

- [#440](https://github.com/manucoffin/faster-fixes/pull/440) [`91ab688`](https://github.com/manucoffin/faster-fixes/commit/91ab6885f1700275319aa4dae5a8036cba6ac162) Thanks [@manucoffin](https://github.com/manucoffin)! - New `get_feedback` tool: takes a `feedback_id` and returns one feedback item in full as markdown, with its Screenshot as an image. When the feedback has a Recording, a Timeline section lists what the reviewer did before submitting, merged in time order with the console logs and network requests. `list_feedbacks` describes the Recording line each recorded item carries, and its workflow becomes list, get one in full with `get_feedback`, fix, update the status. The `GetFeedbackJsonResponse`, `FeedbackRecordingJson` and `RecordingStepJson` types match what the agent API returns for a single feedback.

## 0.1.0

### Minor Changes

- [#358](https://github.com/manucoffin/faster-fixes/pull/358) [`b67f273`](https://github.com/manucoffin/faster-fixes/commit/b67f27305e5320cc650ef8945592c039e3e6df77) Thanks [@manucoffin](https://github.com/manucoffin)! - New `list_videos` tool: lists the project's videos that are ready for review, with their id, title, filename, duration, pixel size and open feedback count. `list_feedbacks` accepts `video_id` to list one video's feedback; it cannot be combined with `page_url`. The `FeedbackJson` type gains `videoId` and `selection`, `pageUrl` becomes nullable, and `ListFeedbacksJsonResponse` gains the optional `video` block, matching what the agent API returns.

## 0.0.7

### Patch Changes

- [#279](https://github.com/manucoffin/faster-fixes/pull/279) [`4c9403d`](https://github.com/manucoffin/faster-fixes/commit/4c9403d70b214a37e1206c47eb8a045bd236a7d7) Thanks [@manucoffin](https://github.com/manucoffin)! - `list_feedbacks` tool: the description now states that each Feedback carries the Custom metadata the site attached, next to the captured console logs and network requests. The `FeedbackJson` type gains `customMetadata`, `metadata` and `diagnosticTrail` so it matches what the agent API returns. No behavioral change.

## 0.0.6

### Patch Changes

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`24fa3b3`](https://github.com/manucoffin/faster-fixes/commit/24fa3b338844a4b35147ac18fbbda9642d9904e7) Thanks [@manucoffin](https://github.com/manucoffin)! - `create_feedbacks` tool: the summary returned when the plan limit is reached separates its two sentences with a colon rather than an em dash. No behavioral change.

## 0.0.5

- `list_feedbacks` tool description now states that captured console logs and network requests (the Diagnostic Trail) are included in the returned feedback. No behavioral change — the trail already flows through from the agent API; this just makes it discoverable to the calling agent.

## 0.0.4

- `create_feedbacks` tool: bulk-create feedback items from another tool's export (BugHerd, Marker.io, Userback, Usersnap). Atomic batch up to 100 items per call, preserves original timestamps, attributes to a named reviewer, and skips integration fan-out (no GitHub issues auto-opened on import).
- Internal: split `index.ts` into per-tool modules under `src/tools/` and extracted shared types/schemas for easier extension.

## 0.0.3

- Fix: default API origin normalized to `https://www.faster-fixes.com` (previously omitted the `www` subdomain, causing redirects).

## 0.0.2

- Fix: tool input schemas now use a plain object shape, matching the MCP SDK's expected format.
- Build: dist paths switched to ESM (`dist/index.mjs` / `dist/index.d.mts`).
- Docs: expanded setup instructions covering multiple editors.

## 0.0.1

### Initial release

- `list_feedbacks` tool: list feedback items with status/page URL filters, markdown or JSON output
- `update_feedback_status` tool: update feedback status (new, in_progress, resolved, closed)
- Token-based authentication via `FASTER_FIXES_TOKEN` environment variable
- Project targeting via `FASTER_FIXES_PROJECT` environment variable
