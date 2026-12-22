---
"@fasterfixes/core": minor
"@fasterfixes/widget": minor
"@fasterfixes/react": patch
"@fasterfixes/vue": patch
"@fasterfixes/angular": patch
"@fasterfixes/svelte": patch
---

Add Open origins: on an origin a Member opened in the Project settings, the Widget shows to every visitor, without a Reviewer link. The visitor gives their name in the comment form of their first Feedback, or on the card of a narrated Recording, and becomes a Reviewer recognised afterwards by their browser. Attachments, the narrated Recording, the conversation and the automatic Recording work as for any Reviewer. See https://faster-fixes.com/docs/concepts/open-origins.

The Widget now sends one request per page load for a visitor without a Reviewer token, `GET /api/v1/widget/visitor`, whether or not anything is open: the setting lives in the dashboard, so the Widget has to ask. It needs no preflight, counts against no limit, and a closed answer may be kept by the browser for five minutes. Until the origin is known to be open, the Widget loads no other file and writes nothing to the browser. A browser that holds the token of a deactivated Reviewer, or a token the origin does not accept, now gets no Widget, where it used to show one whose every request was refused.

On a self-hosted instance, update the server before the Widget. An older server answers the new request with `404`, and the Widget then shows nothing, as before.

New label keys set the visitor's text: `visitorName`, `visibleToEveryone`, `visibleToTeam` and `openFeedbackRefused`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#labels.

`@fasterfixes/core` adds `getVisitorAccess` and `createReviewer` to `FasterFixesClient`, as optional methods of `FeedbackClient` so an injected client written before this release keeps working and shows no Widget to a browser without a token, lets `getFeedback` be called without a token, adds the optional `openOrigin`, `sharedReview` and `reviewer` on `WidgetConfig`, and the `VisitorAccess`, `CreateReviewerResponse` and `ReviewerTokenStatus` types. `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` need no change and pick it up with the Widget.
