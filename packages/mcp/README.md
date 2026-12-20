# @fasterfixes/mcp

> **[Documentation](https://faster-fixes.com/docs/mcp/setup)** · [Website](https://faster-fixes.com)

A stdio bridge to the MCP server of [Faster Fixes](https://faster-fixes.com), for AI clients that launch a local process.

Clients leave Feedback on your site through the Widget. The Faster Fixes MCP server lets your coding agent read that Feedback, fix it, set its Status and talk to the team and the Reviewer. The server runs on the instance, at `/api/mcp`. This package relays it over stdio: it defines no tool of its own, so the tools you see are those of your instance and your token.

## Do you need this package?

If your client connects to an MCP server by URL, you do not. Connect it to `https://www.faster-fixes.com/api/mcp` and install nothing: sign in from your browser when your client supports it, as Claude Code, the Claude apps and VS Code do, or send your API token in an `Authorization: Bearer` header. The [Setup guide](https://faster-fixes.com/docs/mcp/setup) shows how for each client.

Use this package when your client only launches local processes.

## Prerequisites

1. **Node.js 20** or later.
2. **An API token**: Integrations, then API tokens, then Create token. Its scopes decide which tools your agent sees.
3. **Optionally, a default Project**: its `id`, or its public ID (`proj_...`) from Project Settings.

## Installation

No global install is needed: `npx` runs the package.

### Claude Code

```bash
claude mcp add faster-fixes -s project \
  --env FASTER_FIXES_TOKEN=ff_agent_xxx \
  --env FASTER_FIXES_PROJECT=proj_xxx \
  -- npx -y @fasterfixes/mcp
```

Or add to `.mcp.json` at your project root:

```json
{
  "mcpServers": {
    "faster-fixes": {
      "command": "npx",
      "args": ["-y", "@fasterfixes/mcp"],
      "env": {
        "FASTER_FIXES_TOKEN": "ff_agent_your_token_here",
        "FASTER_FIXES_PROJECT": "proj_your_project_id"
      }
    }
  }
}
```

### Cursor

Add the same `mcpServers` block to `.cursor/mcp.json` in your project, or to `~/.cursor/mcp.json` for every project.

### VS Code (GitHub Copilot)

Add to `.vscode/mcp.json` in your project:

```json
{
  "servers": {
    "faster-fixes": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@fasterfixes/mcp"],
      "env": {
        "FASTER_FIXES_TOKEN": "ff_agent_your_token_here",
        "FASTER_FIXES_PROJECT": "proj_your_project_id"
      }
    }
  }
}
```

VS Code uses `"servers"`, not `"mcpServers"`, and requires `"type": "stdio"`.

### Windsurf

Add the same `mcpServers` block to `~/.codeium/windsurf/mcp_config.json`.

### Codex

Add to `.codex/config.toml` in your project, or to `~/.codex/config.toml` for every project:

```toml
[mcp_servers.faster-fixes]
command = "npx"
args = ["-y", "@fasterfixes/mcp"]

[mcp_servers.faster-fixes.env]
FASTER_FIXES_TOKEN = "ff_agent_your_token_here"
FASTER_FIXES_PROJECT = "proj_your_project_id"
```

### Zed

Add to `~/.config/zed/settings.json`:

```json
{
  "context_servers": {
    "faster-fixes": {
      "command": "npx",
      "args": ["-y", "@fasterfixes/mcp"],
      "env": {
        "FASTER_FIXES_TOKEN": "ff_agent_your_token_here",
        "FASTER_FIXES_PROJECT": "proj_your_project_id"
      }
    }
  }
}
```

## Environment variables

| Variable               | Required | Description                                                                                                                                       |
| ---------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FASTER_FIXES_TOKEN`   | Yes      | An API token, from Integrations, then API tokens.                                                                                                 |
| `FASTER_FIXES_PROJECT` | No       | The default Project, by `id` or public ID (`proj_...`). Calls that name no Project use it. Without it, they cover every Project the token covers. |
| `FASTER_FIXES_URL`     | No       | The instance's address. Defaults to `https://www.faster-fixes.com`. Set it for a self-hosted instance.                                            |

## Tools

The bridge shows the tools the instance announces to your token: listing and reading Feedback with its Screenshot, setting its Status, importing Feedback, Internal notes, Replies to the Reviewer, Projects, Reviewers and Members. A token without a scope does not see the tools that need it. The [Tools reference](https://faster-fixes.com/docs/mcp/tools) describes each one.

A configuration written for 0.x keeps working: `list_feedbacks`, `get_feedback`, `list_videos`, `create_feedbacks` and `update_feedback_status` are still there for a token with the same scopes. Lists now come in pages of 20, each ending with the cursor of the next page.

## Agent Skill (optional)

The **fix-feedback** skill teaches your agent the whole loop: fetch, fix, resolve.

```bash
npx skills add manucoffin/faster-fixes --skill fix-feedback
```

Then say `fix feedback`. It works with Claude Code, Cursor, Windsurf and other agents through [skills.sh](https://skills.sh).

## When the bridge stops

The bridge writes nothing but the protocol on its standard output. It stops at start, with one sentence on its error stream, when:

- `FASTER_FIXES_TOKEN` is not set;
- the instance refuses the token (`401`): it is unknown, revoked or expired;
- the instance has no `/api/mcp` (`404`): upgrade the instance, or stay on `@fasterfixes/mcp` 0.x.

Any other failure to reach the instance does not stop it: the call that met it answers with an error, and the next call tries again.

## Security

- The token's scopes and Project coverage are the only boundary. `FASTER_FIXES_PROJECT` is a default, not a restriction.
- No tool deletes anything.
- Tokens can be revoked at once from the dashboard.
- Each tool call counts as one request in the Organization's request budget.

## License

[MIT](./LICENSE)
