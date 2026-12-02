---
"@fasterfixes/core": minor
"@fasterfixes/widget": minor
"@fasterfixes/react": minor
"@fasterfixes/vue": patch
"@fasterfixes/angular": patch
"@fasterfixes/svelte": patch
---

Add the narrated Recording: a Reviewer starts it from a microphone control in the toolbar, shows the problem on the page while speaking, stops it and sends it, with an optional written note. It carries a reconstruction of the page and the Reviewer's voice, never the values typed into form fields, and the server transcribes the voice. It is offered only in a desktop browser, in a secure context, with a microphone the Reviewer allows. See https://faster-fixes.com/docs/widget/narrated-recording.

It is on by default: every site that installs this version shows the microphone control, with no code change. Turn it off with `narratedRecording: false`, or `data-narrated-recording="false"` on the script tag, where only the value `"false"` turns it off. `captureRecording: false` turns off the automatic Recording only. A `Permissions-Policy: microphone=()` header refuses the microphone as a second lock.

New `narrated*` label keys set the text of the control, its cards and the pill shown while recording; the cards also use `cancelButton`, `closeButton` and `retryButton`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#narrated-recording-labels.

On a self-hosted instance, update the server before the Widget. A server older than the feature does not offer the narrated Recording, so an upgraded Widget shows no microphone control until the server is updated.

`FeedbackProvider` in `@fasterfixes/react` accepts `narratedRecording` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged. `@fasterfixes/core` adds `sendNarratedRecording` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working, the `NarratedRecordingUpload`, `NarratedRecordingData`, `NarratedRecordingAudioSegment`, `NarratedRecordingUploadOptions`, `NarratedRecordingUploadResult`, `LanguageHint` and `DiagnosticEntry` types, the optional `narratedRecordingOffered` and `narratedRecordingMaxDurationSeconds` on `WidgetConfig`, `narratedRecording` on `FeedbackItem`, `count` on `ConsoleEntry` and `leftOut` on `DiagnosticTrail`.
