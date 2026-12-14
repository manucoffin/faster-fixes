# ADR-0042: The MCP server takes two credentials, an API token for the Organization and an MCP connection for a Member

- **Status**: Accepted
- **Date**: 2026-12-14

## Context

The MCP server (ADR-0041) first took the API token alone. Every first-party MCP server also offers the interactive path: paste the server URL in a client and sign in. Better Auth, already the app's Auth, ships the OAuth authorization server (`@better-auth/mcp`, `@better-auth/oauth-provider`, `@better-auth/cimd`), and two trials ran the flow end to end from Claude Code at the installed version. An API token belongs to the Organization and never acts on behalf of a Member (ADR-0038).

## Decision

- **OAuth sign-in is added next to the API token, never in its place.** The token keeps autonomous agents, CI, scripts and the `@fasterfixes/mcp` bridge.
- **An MCP connection is the authorization a Member gives one MCP client to act for them in one Organization.** It is valid on `/api/mcp` only: REST v2 stays on the API token alone.
- **The two credentials are two Actors.** An API token acts as `api`, for the Organization. An MCP connection acts as `user`, the Member, marked with the client's name.
- **One endpoint takes both**, told apart by the token prefix: `ff_api_` or `ff_agent_` goes to the API token path, a request with no credential gets the `401` challenge that starts the sign-in, anything else is checked as an MCP connection.
- **Every Role may connect, and a connection never grants more than the Member can do in the dashboard.** The Role is read at each call, so a demotion narrows the connection at once.
- **The permissions are read on the MCP connection at each call, not in the access token.** The `scope` claim of the token is not what authorizes a call: the last consent applies everywhere at the next call, and ending a connection takes effect at the next call, not when a token expires.
- **One MCP connection is one Member, one client and one Organization**, the client being the application, on however many machines.
- **Picking the Organization never changes the active Organization of the dashboard.** The choice is kept out of the browser session.
- **The consent page shows at every sign-in**, whatever the client sends.
- **A client registers by its Client ID Metadata Document only.** No Dynamic Client Registration.

## Alternatives considered

- **OAuth as the only path.** Rejected: autonomous agents, CI and scripts have no one to click.
- **The API token as the only path.** Rejected: it leaves out the sign-in every first-party server offers.
- **An MCP connection acting as `api`.** Rejected: the Member authorized it, not the Organization. Acting as `user` with no client mark was rejected too: it loses "resolved by an agent" against "resolved by hand".
- **Trusting the `scope` claim of the access token.** Rejected: a JWT access token cannot be revoked during its hour, and each sign-in would keep its own permissions while the dashboard showed their union.
- **Dynamic Client Registration.** Rejected: the specification deprecates it and it lets anyone declare a client under a name and logo of their choice.
- **Every Organization of the User on one connection**, with an `organization` argument on the tools. Rejected: one connection, one Organization.

## Consequences

- Cursor and Windsurf, which document Dynamic Client Registration, use the API token. ChatGPT is not promised while Better Auth rejects its metadata document.
- Every call through an MCP connection costs a read of the connection and of the Role.
- A reader of the code finds scopes in the access token that are not checked. That is deliberate.
- Ending an MCP connection deletes the consent row and the refresh tokens together, and signs out every machine: there is no way to end one machine only.
- A self-hosted instance needs HTTPS or localhost, and must reach the client's domain to fetch its document; otherwise the API token is the only path.
- The Better Auth packages move fast: `@better-auth/core` becomes a direct dependency, and a version bump is checked against the two mechanisms the trials ran (the Organization kept in a cookie of ours, the forced consent).
