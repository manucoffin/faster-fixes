---
"@fasterfixes/core": minor
"@fasterfixes/widget": minor
"@fasterfixes/react": patch
"@fasterfixes/vue": patch
"@fasterfixes/angular": patch
"@fasterfixes/svelte": patch
---

Add Attachments: a Reviewer adds up to five files to a Feedback from a paperclip in the comment form, such as a brief, a logo, an export or a photo taken on a phone. Images, PDF, text, CSV, JSON and Word, Excel and PowerPoint documents are accepted, 4 MB each; an image above 4 MB is resized to fit, a GIF never. Each file uploads as soon as it is picked, and Submit waits for the uploads. The Pin lists the Attachments of a Feedback under its Description, a click downloads the file, and the Reviewer removes one by editing their own Feedback. See https://faster-fixes.com/docs/widget/attachments.

It needs no code change: the paperclip shows when the server announces Attachments. On a self-hosted instance, update the server before the Widget. A server older than the feature does not announce them, so an upgraded Widget shows no paperclip until the server is updated.

The picker's rules, the comment form's chips, the uploads and the resizing live in a file of their own, loaded the first time a Reviewer uses the paperclip: `dist/attachments.iife.js` from the CDN for the script embed, at the Widget's version, and a separate chunk of your bundle for the framework packages. A Content Security Policy that allows the CDN host or uses a nonce covers it, as it covers the recorder file.

New `attach*` and `attachment*` label keys set the text of the paperclip, the chips and the lines under them, and `removeAttachment` also names the remove control in the Pin. If you pass `labels`, translate them: see https://faster-fixes.com/docs/widget/customization#attachment-labels.

`@fasterfixes/core` adds `uploadAttachment` to `FasterFixesClient`, as an optional method of `FeedbackClient` so an injected client written before this release keeps working and shows no paperclip, the `FeedbackAttachment`, `AttachmentUpload` and `AttachmentContentType` types, the closed list and caps (`ATTACHMENT_EXTENSIONS_BY_TYPE`, `ATTACHMENT_PICKER_ACCEPT`, `ATTACHMENTS_PER_PARENT`, `WIDGET_ATTACHMENT_MAX_SIZE`, `getAttachmentContentType`), the optional `attachmentsOffered` on `WidgetConfig`, `attachments` on `FeedbackItem` and on `CreateFeedbackData`, and `removeAttachments` on `UpdateFeedbackData`. `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular` and `@fasterfixes/svelte` need no change and pick it up with the Widget.
