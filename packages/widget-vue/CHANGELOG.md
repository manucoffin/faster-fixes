# @fasterfixes/vue

## 1.0.3

### Patch Changes

- [#627](https://github.com/manucoffin/faster-fixes/pull/627) [`cfe57cd`](https://github.com/manucoffin/faster-fixes/commit/cfe57cd31cbd725363e132991ed929724f539686) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the narrated Recording: a Reviewer starts it from a microphone control in the toolbar, shows the problem on the page while speaking, stops it and sends it, with an optional written note. It carries a reconstruction of the page and the Reviewer's voice, never the values typed into form fields, and the server transcribes the voice. It is offered only in a desktop browser, in a secure context, with a microphone the Reviewer allows. See https://faster-fixes.com/docs/widget/narrated-recording.

  It is on by default: every site that installs this version shows the microphone control, with no code change. Turn it off with `narratedRecording: false`, or `data-narrated-recording="false"` on the script tag, where only the value `"false"` turns it off. `captureRecording: false` turns off the automatic Recording only. A `Permissions-Policy: microphone=()` header refuses the microphone as a second lock.

  New `narrated*` label keys set the text of the control, its cards and the pill shown while recording; the cards also use `cancelButton`, `closeButton` and `retryButton`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#narrated-recording-labels.

  On a self-hosted instance, update the server before the Widget. A server older than the feature does not offer the narrated Recording, so an upgraded Widget shows no microphone control until the server is updated.

  `FeedbackProvider` in `@fasterfixes/react` accepts `narratedRecording` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged. `@fasterfixes/core` adds `sendNarratedRecording` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working, the `NarratedRecordingUpload`, `NarratedRecordingData`, `NarratedRecordingAudioSegment`, `NarratedRecordingUploadOptions`, `NarratedRecordingUploadResult`, `LanguageHint` and `DiagnosticEntry` types, the optional `narratedRecordingOffered` and `narratedRecordingMaxDurationSeconds` on `WidgetConfig`, `narratedRecording` on `FeedbackItem`, `count` on `ConsoleEntry` and `leftOut` on `DiagnosticTrail`.

- Updated dependencies [[`4c1f724`](https://github.com/manucoffin/faster-fixes/commit/4c1f724eb2aea98b48a0bc5202154547ed9718ef), [`cfe57cd`](https://github.com/manucoffin/faster-fixes/commit/cfe57cd31cbd725363e132991ed929724f539686)]:
  - @fasterfixes/widget@1.6.0

## 1.0.2

### Patch Changes

- [#488](https://github.com/manucoffin/faster-fixes/pull/488) [`b2cc3d3`](https://github.com/manucoffin/faster-fixes/commit/b2cc3d3aa0da1976f6453f06b659ce9292038a2c) Thanks [@manucoffin](https://github.com/manucoffin)! - Select an area of the page as well as an element. In feedback mode, a click still makes an element Selection; a drag with a mouse or pen makes an area Selection, a rectangle of the viewport, for Feedback on a gap between elements, part of a large image or chart, or whitespace. No option or toggle: the gesture decides. Movement under 6 pixels still counts as a click, an area is at least 8 by 8 pixels and stops at the viewport edges, Escape during a drag discards the rectangle and stays in feedback mode, and touch screens keep scrolling on drag and selecting an element on tap. The Screenshot stays the full viewport. See https://faster-fixes.com/docs/concepts/how-it-works.

  The selector of an area Feedback targets its container, the smallest element that holds the whole rectangle, and its Pin sits at the rectangle's top-left corner. Hovering or opening that Pin redraws the area. A hint next to the cursor names both gestures, set through the new `annotationHint` label, and the new `hint`, `area` and `pin-area` parts style the hint and the rectangles. `@fasterfixes/core` makes `SelectionGeometry` a union of the new `ElementSelectionGeometry` and `AreaSelectionGeometry` types, told apart by their `element` and `click` or `area` keys.

  `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` gain the feature with no change to your integration.

- Updated dependencies [[`b2cc3d3`](https://github.com/manucoffin/faster-fixes/commit/b2cc3d3aa0da1976f6453f06b659ce9292038a2c)]:
  - @fasterfixes/widget@1.5.0

## 1.0.1

### Patch Changes

- [#279](https://github.com/manucoffin/faster-fixes/pull/279) [`bdec91d`](https://github.com/manucoffin/faster-fixes/commit/bdec91d566116d24297455f600236eacb0445a76) Thanks [@manucoffin](https://github.com/manucoffin)! - Add the `customMetadata` option: key/value pairs your site attaches to every Feedback, such as a user ID, a release version or a tenant. Pass a plain object, or a function the Widget calls at each submission so a value known only after sign-in is always current. Keys are strings and values are `string`, `number`, `boolean` or `null`. At most 50 keys are sent, keys are cut to 40 characters and values to 500; extra keys are dropped, long values truncated, and in development the Widget logs a warning for each, and for a key that looks sensitive, such as `token` or `email`. A function that throws sends the Feedback without Custom metadata. The pairs are independent of `captureDiagnostics`, shown to your team in the dashboard, the agent API and mirrored Issues, and never returned to a Reviewer. With the script tag, call `window.FasterFixes.init({...})` to pass it: there is no `data-*` attribute. `FeedbackProvider` in `@fasterfixes/react` accepts `customMetadata` as a prop, and an inline function does not re-initialise the Widget. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged; use the function form to keep values fresh. `@fasterfixes/core` exports the `CustomMetadata` type, the three limits and `normalizeCustomMetadata`.
- Updated dependencies [[`bdec91d`](https://github.com/manucoffin/faster-fixes/commit/bdec91d566116d24297455f600236eacb0445a76)]:
  - @fasterfixes/widget@1.3.0

## 1.0.0

### Major Changes

- [#214](https://github.com/manucoffin/faster-fixes/pull/214) [`1bdc0a2`](https://github.com/manucoffin/faster-fixes/commit/1bdc0a253a9ff9e22ef234bbbb7236e3c55ac65c) Thanks [@manucoffin](https://github.com/manucoffin)! - First release of `@fasterfixes/vue`, the Vue Embed of the FasterFixes Widget. Install it with `app.use(createFasterFixes({ projectId }))` and control the Widget from any component with `useFeedback()`, which returns `show`, `hide`, `startAnnotation` and `togglePins`, plus `isVisible`, `feedbackItems` and `showPins` as readonly refs. The plugin takes the same options as `@fasterfixes/widget`, does nothing during server rendering, destroys the Widget when the app unmounts, and ignores a second install on the same app. Requires Vue 3.5 or later.

### Patch Changes

- Updated dependencies [[`195b1aa`](https://github.com/manucoffin/faster-fixes/commit/195b1aaa084b64b741b092805e7d6f2450847e25), [`3e86fca`](https://github.com/manucoffin/faster-fixes/commit/3e86fcaea1d1e984aa0276182c190ee479ff9c65)]:
  - @fasterfixes/widget@1.2.0
