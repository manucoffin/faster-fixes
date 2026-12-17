---
"@fasterfixes/widget": patch
---

On a page that enforces Trusted Types with no policy for script URLs, the files the script tag loads on demand (the recorder, Attachments, the conversation panel) now count as unavailable instead of throwing an unhandled rejection. A click on the Reviewer's own Pin opens the popover with Edit and Delete, where it used to open nothing. To get those files under Trusted Types, add a policy that allows the jsDelivr URLs of `@fasterfixes/widget`, or self-host them. See https://faster-fixes.com/docs/widget/content-security-policy.
