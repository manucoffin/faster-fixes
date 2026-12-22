---
"@fasterfixes/core": minor
"@fasterfixes/widget": minor
"@fasterfixes/react": patch
"@fasterfixes/vue": patch
"@fasterfixes/angular": patch
"@fasterfixes/svelte": patch
---

Add the conversation in the Widget: a Pin of the Reviewer's own Feedback, or its row in the list, opens a panel docked on the Widget's side with the Status, the Feedback and its Attachments, the Replies of the team in Markdown, oldest first, and a reply field that takes up to five files. The page stays usable beside it. Edit and Delete of the Feedback move into the panel, and another Reviewer's Feedback keeps the compact popover, now without Edit and Delete. The Feedback page's "Open on the site" link carries `ff_feedback`, which the Widget reads, removes from the URL and opens. See https://faster-fixes.com/docs/widget/conversation.

It needs no code change: the panel shows when the server announces it. On a self-hosted instance, update the server before the Widget. A server older than the feature does not announce it, so an upgraded Widget keeps today's popover, Edit and Delete included, until the server is updated.

The panel, its styles, the Markdown parser and the full-size image view live in a file of their own, loaded the first time a Reviewer opens the panel: `dist/conversation.iife.js` from the CDN for the script embed, at the Widget's version, and a separate chunk of your bundle for the framework packages. A Content Security Policy that allows the CDN host or uses a nonce covers it, as it covers the recorder file. When it cannot be loaded, the Reviewer's own Feedback opens the popover. Pictures of Attachments in the panel come from the storage host: allow it in `img-src`, or the panel shows the file's extension instead.

New label keys set the panel's text: `conversationTitle`, `statusNew`, `statusInProgress`, `statusResolved`, `statusArchived`, `repliesTitle`, `noReplies`, `repliesLoading`, `repliesFailed`, `replyTime`, `replyPlaceholder`, `sendReply`, `replyFailed`, `openAttachmentImage`, `downloadAttachment` and `feedbackUnavailable`. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#conversation-labels.

`@fasterfixes/core` adds `getReplies` and `createReply` to `FasterFixesClient`, as optional methods of `FeedbackClient` so an injected client written before this release keeps working and offers no conversation, the `Reply`, `ReplyAuthor`, `ReplyListResponse` and `CreateReplyData` types, `own` on `FeedbackItem`, the optional `conversationOffered` on `WidgetConfig`, `URL_PARAM_FEEDBACK`, `REPLY_BODY_MAX_LENGTH`, and the `readUrlParam` and `withoutUrlParams` helpers. `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` need no change and pick it up with the Widget.
