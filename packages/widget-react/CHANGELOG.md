# Changelog

## 1.2.3

### Patch Changes

- Updated dependencies [[`a4791fc`](https://github.com/manucoffin/faster-fixes/commit/a4791fc046b895ba1aab70053f24e717a948144e)]:
  - @fasterfixes/widget@1.7.1

## 1.2.2

### Patch Changes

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

- Updated dependencies [[`2836f01`](https://github.com/manucoffin/faster-fixes/commit/2836f01118d95f866133470d6cd091ae7957c706), [`6126076`](https://github.com/manucoffin/faster-fixes/commit/6126076ee5d73c39649c761b06ac06399ecb96af), [`51acc6f`](https://github.com/manucoffin/faster-fixes/commit/51acc6f2d01c1a3403bc17b640d1f8fb65b4222c), [`dc6fd53`](https://github.com/manucoffin/faster-fixes/commit/dc6fd53366f4af4f83d100e87e82cdea11473949), [`4882afc`](https://github.com/manucoffin/faster-fixes/commit/4882afca21886ab4eb421623822f4087596445ec), [`8c309d4`](https://github.com/manucoffin/faster-fixes/commit/8c309d4035057f04bf710b0b9617afb17cb65d7b), [`a2d4430`](https://github.com/manucoffin/faster-fixes/commit/a2d4430acfc25e497b459b2e3d5e2eaa1c4fef43)]:
  - @fasterfixes/widget@1.7.0

## 1.2.1

### Patch Changes

- Updated dependencies [[`8ebabee`](https://github.com/manucoffin/faster-fixes/commit/8ebabee60a001c7f585656eb3f7440d6f56dff43)]:
  - @fasterfixes/widget@1.6.1

## 1.2.0

### Minor Changes

- [#627](https://github.com/manucoffin/faster-fixes/pull/627) [`4c1f724`](https://github.com/manucoffin/faster-fixes/commit/4c1f724eb2aea98b48a0bc5202154547ed9718ef) Thanks [@manucoffin](https://github.com/manucoffin)! - Add `captureScreenshot` to turn off the Screenshot. On a very large page the capture copies the computed styles of every element and fetches its fonts and images again, which can freeze the tab for a moment when the Reviewer selects an element. With `captureScreenshot: false`, or `data-capture-screenshot="false"` on the script tag, where only the value `"false"` turns it off, the Widget never takes a Screenshot: none at the Selection, no fallback capture after submit, none with a narrated Recording. The Feedback keeps its Selection, Diagnostic Trail, Recording and Custom metadata. It defaults to `true`, so nothing changes for sites that leave it out. To keep Screenshots and leave only a heavy section out of them, put `data-ff-block` on it. See https://faster-fixes.com/docs/widget/recording#turning-off-the-screenshot.

  `FeedbackProvider` in `@fasterfixes/react` accepts `captureScreenshot` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged.

- [#627](https://github.com/manucoffin/faster-fixes/pull/627) [`cfe57cd`](https://github.com/manucoffin/faster-fixes/commit/cfe57cd31cbd725363e132991ed929724f539686) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the narrated Recording: a Reviewer starts it from a microphone control in the toolbar, shows the problem on the page while speaking, stops it and sends it, with an optional written note. It carries a reconstruction of the page and the Reviewer's voice, never the values typed into form fields, and the server transcribes the voice. It is offered only in a desktop browser, in a secure context, with a microphone the Reviewer allows. See https://faster-fixes.com/docs/widget/narrated-recording.

  It is on by default: every site that installs this version shows the microphone control, with no code change. Turn it off with `narratedRecording: false`, or `data-narrated-recording="false"` on the script tag, where only the value `"false"` turns it off. `captureRecording: false` turns off the automatic Recording only. A `Permissions-Policy: microphone=()` header refuses the microphone as a second lock.

  New `narrated*` label keys set the text of the control, its cards and the pill shown while recording; the cards also use `cancelButton`, `closeButton` and `retryButton`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#narrated-recording-labels.

  On a self-hosted instance, update the server before the Widget. A server older than the feature does not offer the narrated Recording, so an upgraded Widget shows no microphone control until the server is updated.

  `FeedbackProvider` in `@fasterfixes/react` accepts `narratedRecording` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged. `@fasterfixes/core` adds `sendNarratedRecording` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working, the `NarratedRecordingUpload`, `NarratedRecordingData`, `NarratedRecordingAudioSegment`, `NarratedRecordingUploadOptions`, `NarratedRecordingUploadResult`, `LanguageHint` and `DiagnosticEntry` types, the optional `narratedRecordingOffered` and `narratedRecordingMaxDurationSeconds` on `WidgetConfig`, `narratedRecording` on `FeedbackItem`, `count` on `ConsoleEntry` and `leftOut` on `DiagnosticTrail`.

### Patch Changes

- Updated dependencies [[`4c1f724`](https://github.com/manucoffin/faster-fixes/commit/4c1f724eb2aea98b48a0bc5202154547ed9718ef), [`cfe57cd`](https://github.com/manucoffin/faster-fixes/commit/cfe57cd31cbd725363e132991ed929724f539686)]:
  - @fasterfixes/widget@1.6.0

## 1.1.1

### Patch Changes

- Updated dependencies [[`b2cc3d3`](https://github.com/manucoffin/faster-fixes/commit/b2cc3d3aa0da1976f6453f06b659ce9292038a2c)]:
  - @fasterfixes/widget@1.5.0

## 1.1.0

### Minor Changes

- [#440](https://github.com/manucoffin/faster-fixes/pull/440) [`91ab688`](https://github.com/manucoffin/faster-fixes/commit/91ab6885f1700275319aa4dae5a8036cba6ac162) Thanks [@manucoffin](https://github.com/manucoffin)! - Recording is on by default: every site that installs this version attaches to each page Feedback a reconstruction of the last minute on the page (its content as it changed, and the Reviewer's clicks, scrolling and pointer, never the values typed into form fields). Turn it off with `captureRecording: false`, or `data-capture-recording="false"` on the script tag. See https://faster-fixes.com/docs/widget/recording.

  The Widget keeps a short buffer of the recent past while the page is open and uploads it after the Feedback is created. The comment form shows one muted line when a Recording is attached, set through the new `recordingIncluded` label. `data-ff-mask` replaces the text of an element and its descendants in the Recording; `data-ff-block` replaces the element with a placeholder in the Recording and keeps it out of the Screenshot. The option is independent of `captureDiagnostics`. At `false` the recorder is never loaded. The script embed loads the recorder as a second file from jsDelivr, at its own exact version and with the nonce of its own script tag; a framework Embed bundles it. When the recorder cannot load, the Feedback is sent without a Recording and no error is shown.

  `FeedbackProvider` in `@fasterfixes/react` accepts `captureRecording` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged. `@fasterfixes/core` adds `attachRecording` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working, the `RecordingDetails` type, `recordingFollows` on `CreateFeedbackData`, and the `recordingIncluded` label.

### Patch Changes

- Updated dependencies [[`91ab688`](https://github.com/manucoffin/faster-fixes/commit/91ab6885f1700275319aa4dae5a8036cba6ac162)]:
  - @fasterfixes/widget@1.4.0

## 1.0.3

### Patch Changes

- Updated dependencies [[`928c17f`](https://github.com/manucoffin/faster-fixes/commit/928c17f414770f1a21bd0e08a656565256fc38f7), [`5d37e3a`](https://github.com/manucoffin/faster-fixes/commit/5d37e3a229ded2e5bee2bb11ba030f74103ca3f2), [`4d6a401`](https://github.com/manucoffin/faster-fixes/commit/4d6a401c5ac6d9900bb2ad3d60210164d8972fa4)]:
  - @fasterfixes/widget@1.3.1

## 1.0.2

### Patch Changes

- [#279](https://github.com/manucoffin/faster-fixes/pull/279) [`bdec91d`](https://github.com/manucoffin/faster-fixes/commit/bdec91d566116d24297455f600236eacb0445a76) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the `customMetadata` option: key/value pairs your site attaches to every Feedback, such as a user ID, a release version or a tenant. Pass a plain object, or a function the Widget calls at each submission so a value known only after sign-in is always current. Keys are strings and values are `string`, `number`, `boolean` or `null`. At most 50 keys are sent, keys are cut to 40 characters and values to 500; extra keys are dropped, long values truncated, and in development the Widget logs a warning for each, and for a key that looks sensitive, such as `token` or `email`. A function that throws sends the Feedback without Custom metadata. The pairs are independent of `captureDiagnostics`, shown to your team in the dashboard, the agent API and mirrored Issues, and never returned to a Reviewer. With the script tag, call `window.FasterFixes.init({...})` to pass it: there is no `data-*` attribute. `FeedbackProvider` in `@fasterfixes/react` accepts `customMetadata` as a prop, and an inline function does not re-initialise the Widget. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged; use the function form to keep values fresh. `@fasterfixes/core` exports the `CustomMetadata` type, the three limits and `normalizeCustomMetadata`.
- Updated dependencies [[`bdec91d`](https://github.com/manucoffin/faster-fixes/commit/bdec91d566116d24297455f600236eacb0445a76)]:
  - @fasterfixes/widget@1.3.0

## 1.0.1

### Patch Changes

- Updated dependencies [[`195b1aa`](https://github.com/manucoffin/faster-fixes/commit/195b1aaa084b64b741b092805e7d6f2450847e25), [`3e86fca`](https://github.com/manucoffin/faster-fixes/commit/3e86fcaea1d1e984aa0276182c190ee479ff9c65)]:
  - @fasterfixes/widget@1.2.0

## 1.0.0

### Major Changes

- [#199](https://github.com/manucoffin/faster-fixes/pull/199) [`0651dae`](https://github.com/manucoffin/faster-fixes/commit/0651daee8a972235e424ecda5e4d0bcfd12db8fd) Thanks [@manucoffin](https://github.com/manucoffin)! - `@fasterfixes/react` is now a thin wrapper around `@fasterfixes/widget`. `FeedbackProvider` mounts the same Widget as the script embed, and both embeds share one contract: the same options, the same `labels`, the same CSS custom properties and the same instance methods. `FeedbackProvider` and `useFeedback` keep their names, props and return shape, so for most installs the upgrade is a version bump. Read the list below before upgrading from 0.0.x.

  **Dependencies**
  - The package depends on `@fasterfixes/widget` and no longer on `@fasterfixes/core`, `@floating-ui/react` or `modern-screenshot`. Peer dependencies are unchanged: `react` and `react-dom` 18 or later.

  **Rendering**
  - The Widget renders inside an open Shadow DOM attached to a `[data-ff-widget]` host element. Your site's styles, resets and `!important` rules no longer reach it, and styles that targeted the Widget's elements from your stylesheet no longer apply.
  - The Widget mounts in an effect, on the client, after hydration. On the server and on the first client render, `FeedbackProvider` renders only its `children`.
  - When `FeedbackProvider` unmounts, the Widget is destroyed: it is removed from the page, the Diagnostic Trail stops, and the patched `console`, `fetch` and `XMLHttpRequest` are restored.
  - Changing `projectId`, `apiOrigin`, `color`, `position`, `labels` or `captureDiagnostics` replaces the Widget with a new one. An inline `labels` object is compared by its values, so re-rendering with the same labels keeps the Widget in place.

  **Deprecated props**
  - `classNames` is ignored. It stays in the prop types so existing code compiles, and development builds log a console warning. Theme the Widget with the CSS custom properties `--ff-accent`, `--ff-background`, `--ff-foreground`, `--ff-radius`, `--ff-font-family` and `--ff-z-index` on `[data-ff-widget]`, and with the `::part()` selectors `button`, `overlay`, `popover`, `textarea`, `pin`, `list` and `list-item`. `color` still sets `--ff-accent`.
  - `apiKey` still works: when `projectId` is absent, its value is used as the Project ID. Development builds now log a console warning. Rename it to `projectId`.
  - Both props will be removed in version 2.

  **Removed**
  - The `@fasterfixes/react/internal` entry and `FeedbackProviderCore`. To run the Widget with a custom `FeedbackClient`, use `createWidget` from `@fasterfixes/widget/internal`.

  **Labels**
  - No key was removed or renamed. `Partial<Labels>` now accepts any string for each key; in 0.0.x its types only accepted the default English strings.
  - Strings that were hard-coded in the React UI now come from `labels`: the floating button (`startFeedback`), the exit control (`exitFeedbackMode`), the Feedback list control (`showFeedbackList`, `hideFeedbackList`) and the pins control (`showMarkers`, `hideMarkers`). The pin accessible name (`pinAriaLabel`, a function that receives an excerpt of the comment) and the branding link (`brandingLink`) are also new keys.
  - `closeButton` is now read, as the accessible name of the pin popover close control. `successMessage` is still accepted and still not displayed.

  **Hook**
  - `useFeedback` subscribes to the Widget instance: components re-render when `isVisible`, `feedbackItems` or `showPins` change. Before the Widget mounts, it returns `isVisible: false`, `feedbackItems: []` and `showPins: true`, and its methods do nothing.

  See https://faster-fixes.com/docs/widget/react for the updated documentation.

### Patch Changes

- Updated dependencies [[`9d43ac2`](https://github.com/manucoffin/faster-fixes/commit/9d43ac25e4435ea0b86d245fc9ecd9965c1f3b02)]:
  - @fasterfixes/widget@1.1.0

## 0.0.13

### Patch Changes

- [#197](https://github.com/manucoffin/faster-fixes/pull/197) [`9ec2011`](https://github.com/manucoffin/faster-fixes/commit/9ec2011155c0eb66d95485c5c98b862d2fc0ccdd) Thanks [@manucoffin](https://github.com/manucoffin)! - The comment and pin popovers now stay inside the viewport when the selected element is taller than the screen. When neither side of the element has room, the popover sits against the visible edge of the viewport, over the element, instead of rendering off screen.
- Updated dependencies [[`571b6f9`](https://github.com/manucoffin/faster-fixes/commit/571b6f9f9a00104ece629d6ce45dfb64846e78d8)]:
  - @fasterfixes/core@0.1.0

## 0.0.12

### Patch Changes

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`69e80e5`](https://github.com/manucoffin/faster-fixes/commit/69e80e563af5685cbcae11b511cbfa0c0a674db6) Thanks [@manucoffin](https://github.com/manucoffin)! - Diagnostic Trail: a console argument that `JSON.stringify` cannot represent is now recorded as `[Unserializable]` instead of `[object Object]`. Internal typing cleanup in both packages, with no public API change.

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`68548c8`](https://github.com/manucoffin/faster-fixes/commit/68548c875c5a3ff52753ec70b4ec1668cdccee56) Thanks [@manucoffin](https://github.com/manucoffin)! - Internal cleanup for the React Compiler lint rules: popovers, pins and the feedback list no longer read refs during render or set state synchronously inside effects. No public API change; a few state updates now land one frame earlier.

- [#173](https://github.com/manucoffin/faster-fixes/pull/173) [`e904154`](https://github.com/manucoffin/faster-fixes/commit/e90415436338f37e512a2fc9698197f4d5bbc528) Thanks [@manucoffin](https://github.com/manucoffin)! - Internal typing cleanup: null checks, fallbacks and non-null assertions now match the real types. No public API change. A feedback status the widget does not know still renders with the `new` color, and an invalid `position` still falls back to `bottom-right`.
- Updated dependencies [[`5ec51c6`](https://github.com/manucoffin/faster-fixes/commit/5ec51c67e79287bc8ee457d8df2c29b25225476d), [`69e80e5`](https://github.com/manucoffin/faster-fixes/commit/69e80e563af5685cbcae11b511cbfa0c0a674db6), [`e904154`](https://github.com/manucoffin/faster-fixes/commit/e90415436338f37e512a2fc9698197f4d5bbc528)]:
  - @fasterfixes/core@0.0.8

## 0.0.11

### Patch Changes

- [`4a3e22a`](https://github.com/manucoffin/faster-fixes/commit/4a3e22a5bc2b6b4d58486b2e0fa9ad3d872079ce) Thanks [@manucoffin](https://github.com/manucoffin)! - Screenshots now capture the viewport as currently scrolled instead of the top of the document, so the image matches what the reviewer was looking at when they pinned the feedback.

## 0.0.8

### Added

- `captureDiagnostics` prop on `FeedbackProvider` (default `true`). When enabled, the widget records a Diagnostic Trail — recent console output and network requests — from mount and attaches it to each submitted feedback, giving reviewers the browser context needed to reproduce issues. Capture is invisible to the reviewer. Set `captureDiagnostics={false}` to opt a site out entirely; the widget then never patches `console` or the network. Requires `@fasterfixes/core` 0.0.7+.

## 0.0.7

### Added

- `@fasterfixes/react/internal` subpath export exposing `FeedbackProviderCore`. Marked `@unstable` (no semver guarantees). Lets advanced integrators wire a custom `FeedbackClient` (from `@fasterfixes/core`) into the widget without using a real reviewer token or backend — useful for offline development, e2e tests, and embedded demos.

### Changed

- Internally split `FeedbackProvider` into a public init wrapper (resolves reviewer token + config) and `FeedbackProviderCore` (renders the widget given pre-resolved values). No change to the public `FeedbackProvider` API.
- Core defers portal mounting until after hydration to keep direct Core consumers SSR-safe.

## 0.0.6

### Fixed

- Feedback pin stability: pins now anchor to either the document or the viewport depending on whether the targeted element scrolls with the page, so they no longer drift, disappear, or jump when the user scrolls. Pin positioning logic extracted to shared utilities (`getPinAnchor`, `getPinPlacementMetadata`, `getViewportAnchoringKind`).
- Floating button interaction polish across modes (large internal refactor of the button, pin popover, and comment popover).

## 0.0.5

### Changed

- Screenshots upload in the background after feedback submission instead of blocking the submit. Visitors see "submitted" immediately; the screenshot is attached via a follow-up `attachScreenshot` call. Reduces perceived latency on slow connections.

## 0.0.4

### Changed

- Default API origin updated to `https://www.faster-fixes.com` (canonical host). Existing consumers passing an explicit `apiOrigin` are unaffected.

## 0.0.3

### Added

- Vertical toolbar with smooth expand/collapse animations
- Show/hide feedback pins toggle
- Feedback list toggle with slide-in/out animations
- Dark mode UI theme
- Element highlighting on pin hover and active feedback
- Cross-page feedback list with navigation
- Pending feedback deep linking via sessionStorage
- SPA navigation detection (URL change polling + popstate)
- Close-on-outside-click for pin popover
- Smart pin positioning (flips when near viewport edges)
- `middle-right` and `middle-left` widget positions
- Fade-out animation on successful feedback submission

### Fixed

- Screenshot capture failing with modern CSS color functions (switched to html2canvas-pro)
- Screenshot race condition where blob wasn't ready at submit time
- Widget buttons unclickable during feedback mode
- Dialogs/drawers closing when interacting with the widget
- Pins appearing at wrong position on page reload
- Pin popover retaining stale state (delete/edit) across different feedback items
- Popovers appearing behind the toolbar
- Z-index issues with host page modals and drawers

## 0.0.2

### Added

- Annotation overlay with element highlighting
- Comment popover with submit/cancel/retry states
- Feedback pins with status colors
- Pin popover for viewing, editing, and deleting feedback
- Collapsible feedback list with resolved filter
- Screenshot capture via html2canvas
- Floating UI positioning for popovers
- Configurable position, color, class names, and labels

## 0.0.1

### Added

- `FeedbackProvider` component
- `useFeedback` hook for programmatic control
- Basic floating button with annotation mode
