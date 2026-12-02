---
"@fasterfixes/widget": minor
"@fasterfixes/react": minor
---

Add `captureScreenshot` to turn off the Screenshot. On a very large page the capture copies the computed styles of every element and fetches its fonts and images again, which can freeze the tab for a moment when the Reviewer selects an element. With `captureScreenshot: false`, or `data-capture-screenshot="false"` on the script tag, where only the value `"false"` turns it off, the Widget never takes a Screenshot: none at the Selection, no fallback capture after submit, none with a narrated Recording. The Feedback keeps its Selection, Diagnostic Trail, Recording and Custom metadata. It defaults to `true`, so nothing changes for sites that leave it out. To keep Screenshots and leave only a heavy section out of them, put `data-ff-block` on it. See https://faster-fixes.com/docs/widget/recording#turning-off-the-screenshot.

`FeedbackProvider` in `@fasterfixes/react` accepts `captureScreenshot` as a prop. `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` forward it unchanged.
