---
"@fasterfixes/mcp": major
---

`@fasterfixes/mcp` becomes a stdio bridge to the MCP server of the Faster Fixes instance, at `/api/mcp`. It defines no tool of its own: it relays the instance's tools, calls and instructions, so a token with more scopes sees more tools (Replies, Internal notes, Projects, Reviewers, Members) with no new release. A client that speaks HTTP can connect to `/api/mcp` directly and install nothing.

An unchanged 0.x configuration keeps working and shows the same five tool names. What changes:

- Node 20 or later is required.
- `FASTER_FIXES_PROJECT` is optional. When set, an `id` or a `proj_` public ID, it is the default Project, and a call can still name another one. Without it, the tools cover every Project the token covers.
- Lists come in pages of 20, ending with a sentence that gives the next cursor.
- The instance must serve `/api/mcp`. The cloud does. A self-hosted instance that answers `404` stops the bridge at start with a sentence: upgrade the instance, or stay on `@fasterfixes/mcp` 0.x.
- The bridge also stops at start when `FASTER_FIXES_TOKEN` is missing or refused (`401`). Any other failure to reach the instance is reported on the call that met it, and the next call tries again.
