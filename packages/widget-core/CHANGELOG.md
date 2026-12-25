# Changelog

## 0.7.0

### Minor Changes

- [#989](https://github.com/manucoffin/faster-fixes/pull/989) [`2836f01`](https://github.com/manucoffin/faster-fixes/commit/2836f01118d95f866133470d6cd091ae7957c706) Thanks [@manucoffin](https://github.com/manucoffin)! - Add Attachments: a Reviewer adds up to five files to a Feedback from a paperclip in the comment form, such as a brief, a logo, an export or a photo taken on a phone. Images, PDF, text, CSV, JSON and Word, Excel and PowerPoint documents are accepted, 4 MB each; an image above 4 MB is resized to fit, a GIF never. Each file uploads as soon as it is picked, and Submit waits for the uploads. The Pin lists the Attachments of a Feedback under its Description, a click downloads the file, and the Reviewer removes one by editing their own Feedback. See https://faster-fixes.com/docs/widget/attachments.

  It needs no code change: the paperclip shows when the server announces Attachments. On a self-hosted instance, update the server before the Widget. A server older than the feature does not announce them, so an upgraded Widget shows no paperclip until the server is updated.

  The picker's rules, the comment form's chips, the uploads and the resizing live in a file of their own, loaded the first time a Reviewer uses the paperclip: `dist/attachments.iife.js` from the CDN for the script embed, at the Widget's version, and a separate chunk of your bundle for the framework packages. A Content Security Policy that allows the CDN host or uses a nonce covers it, as it covers the recorder file.

  New `attach*` and `attachment*` label keys set the text of the paperclip, the chips and the lines under them, and `removeAttachment` also names the remove control in the Pin. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#attachment-labels.

  `@fasterfixes/core` adds `uploadAttachment` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working and shows no paperclip, the `FeedbackAttachment`, `AttachmentUpload` and `AttachmentContentType` types, the closed list and caps (`ATTACHMENT_EXTENSIONS_BY_TYPE`, `ATTACHMENT_PICKER_ACCEPT`, `ATTACHMENTS_PER_PARENT`, `WIDGET_ATTACHMENT_MAX_SIZE`, `getAttachmentContentType`), the optional `attachmentsOffered` on `WidgetConfig`, `attachments` on `FeedbackItem` and on `CreateFeedbackData`, and `removeAttachments` on `UpdateFeedbackData`. `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` need no change and pick it up with the Widget.

- [#989](https://github.com/manucoffin/faster-fixes/pull/989) [`dc6fd53`](https://github.com/manucoffin/faster-fixes/commit/dc6fd53366f4af4f83d100e87e82cdea11473949) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the conversation in the Widget: a Pin of the Reviewer's own Feedback, or its row in the list, opens a panel docked on the Widget's side with the Status, the Feedback and its Attachments, the Replies of the team in Markdown, oldest first, and a reply field that takes up to five files. The page stays usable beside it. Edit and Delete of the Feedback move into the panel, and another Reviewer's Feedback keeps the compact popover, now without Edit and Delete. The Feedback page's "Open on the site" link carries `ff_feedback`, which the Widget reads, removes from the URL and opens. See https://faster-fixes.com/docs/widget/conversation.

  It needs no code change: the panel shows when the server announces it. On a self-hosted instance, update the server before the Widget. A server older than the feature does not announce it, so an upgraded Widget keeps today's popover, Edit and Delete included, until the server is updated.

  The panel, its styles, the Markdown parser and the full-size image view live in a file of their own, loaded the first time a Reviewer opens the panel: `dist/conversation.iife.js` from the CDN for the script embed, at the Widget's version, and a separate chunk of your bundle for the framework packages. A Content Security Policy that allows the CDN host or uses a nonce covers it, as it covers the recorder file. When it cannot be loaded, the Reviewer's own Feedback opens the popover. Pictures of Attachments in the panel come from the storage host: allow it in `img-src`, or the panel shows the file's extension instead.

  New label keys set the panel's text: `conversationTitle`, `statusNew`, `statusInProgress`, `statusResolved`, `statusArchived`, `repliesTitle`, `noReplies`, `repliesLoading`, `repliesFailed`, `replyTime`, `replyPlaceholder`, `sendReply`, `replyFailed`, `openAttachmentImage`, `downloadAttachment` and `feedbackUnavailable`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#conversation-labels.

  `@fasterfixes/core` adds `getReplies` and `createReply` to `FasterFixesClient`, as optional methods of `FeedbackClient` so an injected client written before this release keeps working and offers no conversation, the `Reply`, `ReplyAuthor`, `ReplyListResponse` and `CreateReplyData` types, `own` on `FeedbackItem`, the optional `conversationOffered` on `WidgetConfig`, `URL_PARAM_FEEDBACK`, `REPLY_BODY_MAX_LENGTH`, and the `readUrlParam` and `withoutUrlParams` helpers. `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` need no change and pick it up with the Widget.

- [#989](https://github.com/manucoffin/faster-fixes/pull/989) [`8c309d4`](https://github.com/manucoffin/faster-fixes/commit/8c309d4035057f04bf710b0b9617afb17cb65d7b) Thanks [@manucoffin](https://github.com/manucoffin)! - Add Open origins: on an origin a Member opened in the Project settings, the Widget shows to every visitor, without a Reviewer link. The visitor gives their name in the comment form of their first Feedback, or on the card of a narrated Recording, and becomes a Reviewer recognised afterwards by their browser. Attachments, the narrated Recording, the conversation and the automatic Recording work as for any Reviewer. See https://faster-fixes.com/docs/concepts/open-origins.

  The Widget now sends one request per page load for a visitor without a Reviewer token, `GET /api/v1/widget/visitor`, whether or not anything is open: the setting lives in the dashboard, so the Widget has to ask. It needs no preflight, counts against no limit, and a closed answer may be kept by the browser for five minutes. Until the origin is known to be open, the Widget loads no other file and writes nothing to the browser. A browser that holds the token of a deactivated Reviewer, or a token the origin does not accept, now gets no Widget, where it used to show one whose every request was refused.

  On a self-hosted instance, update the server before the Widget. An older server answers the new request with `404`, and the Widget then shows nothing, as before.

  New label keys set the visitor's text: `visitorName`, `visibleToEveryone`, `visibleToTeam` and `openFeedbackRefused`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#labels.

  `@fasterfixes/core` adds `getVisitorAccess` and `createReviewer` to `FasterFixesClient`, as optional methods of `FeedbackClient` so an injected client written before this release keeps working and shows no Widget to a browser without a token, lets `getFeedback` be called without a token, adds the optional `openOrigin`, `sharedReview` and `reviewer` on `WidgetConfig`, and the `VisitorAccess`, `CreateReviewerResponse` and `ReviewerTokenStatus` types. `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` need no change and pick it up with the Widget.

### Patch Changes

- [#989](https://github.com/manucoffin/faster-fixes/pull/989) [`6126076`](https://github.com/manucoffin/faster-fixes/commit/6126076ee5d73c39649c761b06ac06399ecb96af) Thanks [@manucoffin](https://github.com/manucoffin)! - Fix the Widget not starting when the browser blocks site data. Reading the Reviewer token threw on `localStorage`, so neither an invited Reviewer nor a visitor of an Open origin got a Widget, and the token stayed in the URL. The Widget now starts, and the Reviewer is recognised for as long as the page is open.

## 0.6.0

### Minor Changes

- [#627](https://github.com/manucoffin/faster-fixes/pull/627) [`cfe57cd`](https://github.com/manucoffin/faster-fixes/commit/cfe57cd31cbd725363e132991ed929724f539686) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the narrated Recording: a Reviewer starts it from a microphone control in the toolbar, shows the problem on the page while speaking, stops it and sends it, with an optional written note. It carries a reconstruction of the page and the Reviewer's voice, never the values typed into form fields, and the server transcribes the voice. It is offered only in a desktop browser, in a secure context, with a microphone the Reviewer allows. See https://faster-fixes.com/docs/widget/narrated-recording.

  It is on by default: every site that installs this version shows the microphone control, with no code change. Turn it off with `narratedRecording: false`, or `data-narrated-recording="false"` on the script tag, where only the value `"false"` turns it off. `captureRecording: false` turns off the automatic Recording only. A `Permissions-Policy: microphone=()` header refuses the microphone as a second lock.

  New `narrated*` label keys set the text of the control, its cards and the pill shown while recording; the cards also use `cancelButton`, `closeButton` and `retryButton`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#narrated-recording-labels.

  On a self-hosted instance, update the server before the Widget. A server older than the feature does not offer the narrated Recording, so an upgraded Widget shows no microphone control until the server is updated.

  `FeedbackProvider` in `@fasterfixes/react` accepts `narratedRecording` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged. `@fasterfixes/core` adds `sendNarratedRecording` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working, the `NarratedRecordingUpload`, `NarratedRecordingData`, `NarratedRecordingAudioSegment`, `NarratedRecordingUploadOptions`, `NarratedRecordingUploadResult`, `LanguageHint` and `DiagnosticEntry` types, the optional `narratedRecordingOffered` and `narratedRecordingMaxDurationSeconds` on `WidgetConfig`, `narratedRecording` on `FeedbackItem`, `count` on `ConsoleEntry` and `leftOut` on `DiagnosticTrail`.

### Patch Changes

- [#627](https://github.com/manucoffin/faster-fixes/pull/627) [`ccb5989`](https://github.com/manucoffin/faster-fixes/commit/ccb5989125ffb6da0b05cde14897f10cf1b0a13b) Thanks [@manucoffin](https://github.com/manucoffin)! - Report the right operating system for phones and tablets. `getBrowserInfo` returned `Linux` for Android devices and `macOS` for iPhones and iPads, so every Feedback sent from them showed the wrong `os`. Android now reports `Android`, and iPhone, iPod touch and iPad report `iOS`, including an iPad in desktop mode, which sends a Mac user agent and is told apart by its touchscreen. Desktop values are unchanged.

## 0.5.0

### Minor Changes

- [#488](https://github.com/manucoffin/faster-fixes/pull/488) [`b2cc3d3`](https://github.com/manucoffin/faster-fixes/commit/b2cc3d3aa0da1976f6453f06b659ce9292038a2c) Thanks [@manucoffin](https://github.com/manucoffin)! - Select an area of the page as well as an element. In feedback mode, a click still makes an element Selection; a drag with a mouse or pen makes an area Selection, a rectangle of the viewport, for Feedback on a gap between elements, part of a large image or chart, or whitespace. No option or toggle: the gesture decides. Movement under 6 pixels still counts as a click, an area is at least 8 by 8 pixels and stops at the viewport edges, Escape during a drag discards the rectangle and stays in feedback mode, and touch screens keep scrolling on drag and selecting an element on tap. The Screenshot stays the full viewport. See https://faster-fixes.com/docs/concepts/how-it-works.

  The selector of an area Feedback targets its container, the smallest element that holds the whole rectangle, and its Pin sits at the rectangle's top-left corner. Hovering or opening that Pin redraws the area. A hint next to the cursor names both gestures, set through the new `annotationHint` label, and the new `hint`, `area` and `pin-area` parts style the hint and the rectangles. `@fasterfixes/core` makes `SelectionGeometry` a union of the new `ElementSelectionGeometry` and `AreaSelectionGeometry` types, told apart by their `element` and `click` or `area` keys.

  `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` gain the feature with no change to your integration.

## 0.4.0

### Minor Changes

- [#440](https://github.com/manucoffin/faster-fixes/pull/440) [`91ab688`](https://github.com/manucoffin/faster-fixes/commit/91ab6885f1700275319aa4dae5a8036cba6ac162) Thanks [@manucoffin](https://github.com/manucoffin)! - Recording is on by default: every site that installs this version attaches to each page Feedback a reconstruction of the last minute on the page (its content as it changed, and the Reviewer's clicks, scrolling and pointer, never the values typed into form fields). Turn it off with `captureRecording: false`, or `data-capture-recording="false"` on the script tag. See https://faster-fixes.com/docs/widget/recording.

  The Widget keeps a short buffer of the recent past while the page is open and uploads it after the Feedback is created. The comment form shows one muted line when a Recording is attached, set through the new `recordingIncluded` label. `data-ff-mask` replaces the text of an element and its descendants in the Recording; `data-ff-block` replaces the element with a placeholder in the Recording and keeps it out of the Screenshot. The option is independent of `captureDiagnostics`. At `false` the recorder is never loaded. The script embed loads the recorder as a second file from jsDelivr, at its own exact version and with the nonce of its own script tag; a framework Embed bundles it. When the recorder cannot load, the Feedback is sent without a Recording and no error is shown.

  `FeedbackProvider` in `@fasterfixes/react` accepts `captureRecording` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged. `@fasterfixes/core` adds `attachRecording` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working, the `RecordingDetails` type, `recordingFollows` on `CreateFeedbackData`, and the `recordingIncluded` label.

## 0.3.0

### Minor Changes

- [#287](https://github.com/manucoffin/faster-fixes/pull/287) [`4d6a401`](https://github.com/manucoffin/faster-fixes/commit/4d6a401c5ac6d9900bb2ad3d60210164d8972fa4) Thanks [@manucoffin](https://github.com/manucoffin)! - Record where the Selection sat on screen when the Reviewer made it. Each Feedback now carries a `selection` object in its metadata, measured in the same tick the Screenshot capture starts: the viewport size, the selected element's rectangle and the click point, all in viewport CSS pixels. The inbox uses it to draw the Selection frame over the Screenshot. `@fasterfixes/core` exports its shape as the `SelectionGeometry` type. No option, attribute or API contract changes.

## 0.2.0

### Minor Changes

- [#279](https://github.com/manucoffin/faster-fixes/pull/279) [`bdec91d`](https://github.com/manucoffin/faster-fixes/commit/bdec91d566116d24297455f600236eacb0445a76) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the `customMetadata` option: key/value pairs your site attaches to every Feedback, such as a user ID, a release version or a tenant. Pass a plain object, or a function the Widget calls at each submission so a value known only after sign-in is always current. Keys are strings and values are `string`, `number`, `boolean` or `null`. At most 50 keys are sent, keys are cut to 40 characters and values to 500; extra keys are dropped, long values truncated, and in development the Widget logs a warning for each, and for a key that looks sensitive, such as `token` or `email`. A function that throws sends the Feedback without Custom metadata. The pairs are independent of `captureDiagnostics`, shown to your team in the dashboard, the agent API and mirrored Issues, and never returned to a Reviewer. With the script tag, call `window.FasterFixes.init({...})` to pass it: there is no `data-*` attribute. `FeedbackProvider` in `@fasterfixes/react` accepts `customMetadata` as a prop, and an inline function does not re-initialise the Widget. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged; use the function form to keep values fresh. `@fasterfixes/core` exports the `CustomMetadata` type, the three limits and `normalizeCustomMetadata`.

## 0.1.0

### Minor Changes

- [#197](https://github.com/manucoffin/faster-fixes/pull/197) [`571b6f9`](https://github.com/manucoffin/faster-fixes/commit/571b6f9f9a00104ece629d6ce45dfb64846e78d8) Thanks [@manucoffin](https://github.com/manucoffin)! - `DEFAULT_LABELS` gains the strings the widget used to hard-code: `startFeedback`, `exitFeedbackMode`, `showFeedbackList`, `hideFeedbackList`, `showMarkers`, `hideMarkers`, `brandingLink` (the product link in the Feedback list footer), and `pinAriaLabel`, a function that receives the Feedback comment excerpt and returns the pin's accessible name. `Labels` is now an explicit interface whose text keys are typed `string`, so a `Partial<Labels>` accepts any custom wording. No key was removed or renamed.

## 0.0.8

### Patch Changes

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`5ec51c6`](https://github.com/manucoffin/faster-fixes/commit/5ec51c67e79287bc8ee457d8df2c29b25225476d) Thanks [@manucoffin](https://github.com/manucoffin)! - `ApiError`: an error response whose body is not JSON, is `null`, or carries a non-string `error` now yields `"Request failed"` as the message instead of throwing a `TypeError` or passing the raw value through. Well-formed error responses are unchanged.

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`69e80e5`](https://github.com/manucoffin/faster-fixes/commit/69e80e563af5685cbcae11b511cbfa0c0a674db6) Thanks [@manucoffin](https://github.com/manucoffin)! - Diagnostic Trail: a console argument that `JSON.stringify` cannot represent is now recorded as `[Unserializable]` instead of `[object Object]`. Internal typing cleanup in both packages, with no public API change.

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`e904154`](https://github.com/manucoffin/faster-fixes/commit/e90415436338f37e512a2fc9698197f4d5bbc528) Thanks [@manucoffin](https://github.com/manucoffin)! - Internal typing cleanup: null checks, fallbacks and non-null assertions now match the real types. No public API change. A feedback status the widget does not know still renders with the `new` color, and an invalid `position` still falls back to `bottom-right`.

## 0.0.7

### Added

- Diagnostic Trail capture. `createDiagnosticsRecorder({ apiOrigin })` instruments `console`, `fetch`, and `XMLHttpRequest` to keep a bounded in-memory ring of recent console and network activity, snapshotted into a `DiagnosticTrail` when feedback is submitted. Network entries are metadata-only (method, URL, status, duration); the widget's own traffic to the Faster Fixes API is excluded.
- `redactUrl` helper (applied internally during capture) that strips the values of sensitive query params (`token`, `key`, `secret`, …) from captured URLs client-side, so secrets never leave the page.
- New types `DiagnosticTrail`, `ConsoleEntry`, `NetworkEntry`, and `ConsoleLevel`; a new optional `diagnosticTrail` field on `CreateFeedbackData`; and `DIAGNOSTICS_MAX_ENTRIES`, `DIAGNOSTICS_MAX_MESSAGE_BYTES`, and `DIAGNOSTICS_REDACT_PARAMS` constants.

## 0.0.6

### Added

- `FeedbackClient` interface describing the shape implemented by `FasterFixesClient`. Lets consumers swap in custom backends (e.g. localStorage, in-memory mocks) without forking the widget.

## 0.0.5

### Added

- `attachScreenshot(feedbackId, blob, reviewerToken)` method on `FasterFixesClient`. Lets the widget upload a screenshot asynchronously after the feedback record has been created, so the submit interaction is no longer blocked on the upload.

## 0.0.4

### Changed

- `DEFAULT_API_ORIGIN` normalized to `https://www.faster-fixes.com` so client requests use the canonical host (avoids the redirect from the apex domain).

## 0.0.3

### Added

- `DEFAULT_WIDGET_COLOR` and `DEFAULT_WIDGET_POSITION` constants. Color and position are now applied as `FeedbackProvider` props instead of read from the server config, so the widget no longer needs a round-trip to render with the right styling.
- `branding: boolean` field on `WidgetConfig` to support white-label / paid-plan branding removal.

### Removed

- `color` and `position` fields from `WidgetConfig`. These moved to `FeedbackProvider` props in `@fasterfixes/react` — projects upgrading should pass them directly on the provider.

## 0.0.2

### Added

- Client-side logging for screenshot upload debugging
- `getFeedback` now accepts optional `url` parameter to fetch all project feedback

### Fixed

- Screenshot blob not being attached to feedback submissions

## 0.0.1

### Added

- `FasterFixesClient` with full CRUD operations for feedback
- `generateSelector` utility for CSS selector generation
- `getBrowserInfo` utility for browser/OS detection
- `resolveReviewerToken` for URL-based token resolution
- TypeScript types for all API contracts
- Widget position and configuration types
