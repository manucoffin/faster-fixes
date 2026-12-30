<p align="center">
  <h1 align="center">/fasterfixes</h1>
</p>

<p align="center">
  Turn messy client feedback into agent-ready bug reports.
</p>

<p align="center">
  <a href="https://faster-fixes.com">Website</a>
  &nbsp;&bull;&nbsp;
  <a href="https://faster-fixes.com/docs">Docs</a>
  &nbsp;&bull;&nbsp;
  <a href="https://x.com/manucoffin">Twitter</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@fasterfixes/widget"><img src="https://img.shields.io/npm/v/@fasterfixes/widget?label=%40fasterfixes%2Fwidget&color=0a0a0a" alt="@fasterfixes/widget on npm" /></a>
  &nbsp;
  <a href="https://www.npmjs.com/package/@fasterfixes/react"><img src="https://img.shields.io/npm/v/@fasterfixes/react?label=%40fasterfixes%2Freact&color=0a0a0a" alt="@fasterfixes/react on npm" /></a>
  &nbsp;
  <a href="https://www.npmjs.com/package/@fasterfixes/vue"><img src="https://img.shields.io/npm/v/@fasterfixes/vue?label=%40fasterfixes%2Fvue&color=0a0a0a" alt="@fasterfixes/vue on npm" /></a>
  &nbsp;
  <a href="https://www.npmjs.com/package/@fasterfixes/angular"><img src="https://img.shields.io/npm/v/@fasterfixes/angular?label=%40fasterfixes%2Fangular&color=0a0a0a" alt="@fasterfixes/angular on npm" /></a>
  &nbsp;
  <a href="https://www.npmjs.com/package/@fasterfixes/svelte"><img src="https://img.shields.io/npm/v/@fasterfixes/svelte?label=%40fasterfixes%2Fsvelte&color=0a0a0a" alt="@fasterfixes/svelte on npm" /></a>
  &nbsp;
  <a href="https://www.npmjs.com/package/@fasterfixes/mcp"><img src="https://img.shields.io/npm/v/@fasterfixes/mcp?label=%40fasterfixes%2Fmcp&color=0a0a0a" alt="@fasterfixes/mcp on npm" /></a>
  &nbsp;
  <a href="https://github.com/manucoffin/faster-fixes/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-AGPLv3-0a0a0a" alt="License" /></a>
</p>

<p align="center">
  <a href="https://www.opensourcealternatives.to"><img src="https://www.opensourcealternatives.to/badge-osa.svg" alt="As seen on Open Source Alternatives" height="20" /></a>
</p>

---

## About

During the review phase of a web project, clients send feedback through WhatsApp messages, scattered screenshots, and vague descriptions with no link to the page. Developers then spend time deciphering what was meant, finding the right page, and turning it into something actionable.

Faster Fixes replaces that workflow. Clients leave feedback directly on the website through a lightweight widget. The system captures the full context automatically: screenshot, a Recording of the moments leading up to the feedback, page URL, DOM selector, browser metadata, console logs, network requests, and React component tree when available. Developers consume that feedback from a dashboard or directly from their AI coding agent via MCP.

The goal is a short path from client comment to resolved fix:

> **client feedback &rarr; structured context &rarr; AI agent fixes it**

## How It Works

### 1. Collect feedback with the widget

Add the widget to any website: WordPress, Webflow, static HTML, or an app built with any framework. Paste one tag, replacing the Project ID with your own:

```html
<script
  src="https://cdn.jsdelivr.net/npm/@fasterfixes/widget@1/dist/widget.iife.js"
  data-project-id="proj_your_project_id"
  defer
></script>
```

In a React application, use the React embed instead. It mounts the same widget:

```tsx
import { FeedbackProvider } from "@fasterfixes/react";

function App() {
  return (
    <FeedbackProvider projectId="proj_your_project_id">
      <YourApp />
    </FeedbackProvider>
  );
}
```

In a Vue or Nuxt application, use the Vue embed:

```ts
import { createFasterFixes } from "@fasterfixes/vue";

createApp(App)
  .use(createFasterFixes({ projectId: "proj_your_project_id" }))
  .mount("#app");
```

In an Angular or Analog application, use the Angular embed:

```ts
import { provideFasterFixes } from "@fasterfixes/angular";

export const appConfig: ApplicationConfig = {
  providers: [provideFasterFixes({ projectId: "proj_your_project_id" })],
};
```

In a Svelte or SvelteKit application, use the Svelte embed in the root component or layout:

```svelte
<script lang="ts">
  import { initFasterFixes } from "@fasterfixes/svelte";

  initFasterFixes({ projectId: "proj_your_project_id" });
</script>
```

Clients open your site through their review link, then click an element or drag over an area to leave feedback. They can also record the page while explaining the problem out loud. The widget captures the technical context automatically, with no account and no setup required from the client.

See the [script embed](https://faster-fixes.com/docs/widget/install/script-embed), [React](https://faster-fixes.com/docs/widget/install/react), [Vue](https://faster-fixes.com/docs/widget/install/vue), [Angular](https://faster-fixes.com/docs/widget/install/angular) and [Svelte](https://faster-fixes.com/docs/widget/install/svelte) docs, or the snippets for [other frameworks](https://faster-fixes.com/docs/widget/install/other-frameworks).

### 2. Review feedback on the dashboard

Each project has a Task board with its feedback sorted by status. Each item shows the client's comment alongside the captured context. Assign it, set a priority, labels and a due date, or reply to the client, who answers from the widget or a hosted page. Copy any item as a structured markdown report, ready to paste into your AI coding agent.

### 3. Or let your agent handle it via MCP

Connect your AI coding agent to the Faster Fixes MCP server. It can fetch new feedback, read the full context, locate the relevant code, fix the issue, and mark it as resolved, without leaving the terminal.

```bash
claude mcp add --transport http faster-fixes https://www.faster-fixes.com/api/mcp
```

Then run `/mcp` in Claude Code to sign in. See [MCP Setup](#mcp-setup) for Cursor, VS Code, Windsurf, Codex, Gemini CLI and Zed.

## Features

- **Visual feedback widget**: clients click an element or select an area to leave feedback, no training needed
- **Automatic context capture**: screenshot, page URL, DOM selector, component tree, browser info, console logs, network requests
- **Recording**: the page content and the client's interactions over the last minute before each feedback, never the values typed into fields
- **[Narrated Recording](https://faster-fixes.com/docs/widget/narrated-recording)**: clients show the problem while explaining it out loud, with an automatic transcript
- **Video review**: upload a video and collect feedback on a moment, a time range or an area of the frame
- **Developer dashboard**: a Task board per project, with assignees, priorities, labels and due dates
- **[Conversation](https://faster-fixes.com/docs/concepts/conversation)**: reply to clients and keep internal notes under each feedback
- **Markdown export**: copy any feedback item as a structured bug report for AI agents
- **[MCP server](https://faster-fixes.com/docs/mcp/tools)**: AI coding agents fetch, triage, answer and resolve feedback
- **[Agent skill](https://faster-fixes.com/docs/mcp/skill)**: install as a skill for autonomous feedback-to-fix workflows
- **Issue tracker sync**: create issues from feedback in [GitHub](https://faster-fixes.com/docs/integrations/github), [Linear](https://faster-fixes.com/docs/integrations/linear), [Jira](https://faster-fixes.com/docs/integrations/jira) or [Trello](https://faster-fixes.com/docs/integrations/trello), with status synced both ways
- **[Slack notifications](https://faster-fixes.com/docs/integrations/slack)**: post to a channel when feedback arrives or its status changes
- **[REST API](https://faster-fixes.com/docs/api-reference/overview) and [webhooks](https://faster-fixes.com/docs/webhooks/overview)**: connect feedback to your own tools
- **Team collaboration**: organizations, projects, and role-based access
- **Review links**: share a link with clients so they can leave feedback without an account
- **[Self-hosting](https://faster-fixes.com/docs/self-hosting)**: run the full stack on your own infrastructure

## Packages

This monorepo publishes seven npm packages:

| Package                                                                      | Description                       | Install                                         |
| ---------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------- |
| [`@fasterfixes/widget`](https://www.npmjs.com/package/@fasterfixes/widget)   | Feedback widget for any website   | Script tag or `npm install @fasterfixes/widget` |
| [`@fasterfixes/react`](https://www.npmjs.com/package/@fasterfixes/react)     | React embed of the widget         | `npm install @fasterfixes/react`                |
| [`@fasterfixes/vue`](https://www.npmjs.com/package/@fasterfixes/vue)         | Vue embed of the widget           | `npm install @fasterfixes/vue`                  |
| [`@fasterfixes/angular`](https://www.npmjs.com/package/@fasterfixes/angular) | Angular embed of the widget       | `npm install @fasterfixes/angular`              |
| [`@fasterfixes/svelte`](https://www.npmjs.com/package/@fasterfixes/svelte)   | Svelte embed of the widget        | `npm install @fasterfixes/svelte`               |
| [`@fasterfixes/core`](https://www.npmjs.com/package/@fasterfixes/core)       | Framework-agnostic client library | `npm install @fasterfixes/core`                 |
| [`@fasterfixes/mcp`](https://www.npmjs.com/package/@fasterfixes/mcp)         | Stdio bridge to the MCP server    | `npx -y @fasterfixes/mcp`                       |

## MCP Setup

The MCP server is hosted, with nothing to install:

```txt
https://www.faster-fixes.com/api/mcp
```

Its tools cover feedback, comments, projects and reviewers. An agent sees only the [tools](https://faster-fixes.com/docs/mcp/tools) its permissions allow.

### Sign in

Claude Code, the Claude apps and VS Code sign in from your browser, with no secret to store.

<details>
<summary><strong>Claude Code</strong></summary>

```bash
claude mcp add --transport http faster-fixes https://www.faster-fixes.com/api/mcp
```

Then run `/mcp`, choose `faster-fixes` and authenticate.

</details>

<details>
<summary><strong>Claude apps</strong></summary>

Open **Settings**, then **Connectors**, and add a custom connector with the server's URL.

</details>

<details>
<summary><strong>VS Code (GitHub Copilot)</strong></summary>

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "faster-fixes": {
      "type": "http",
      "url": "https://www.faster-fixes.com/api/mcp"
    }
  }
}
```

</details>

### Use an API token

Other clients, autonomous agents and CI use an API token. An owner or admin creates it under [API keys](https://faster-fixes.com/developers/api-keys) on the dashboard. Set it as the `FASTER_FIXES_TOKEN` environment variable. See [API Tokens](https://faster-fixes.com/docs/concepts/api-tokens).

<details>
<summary><strong>Cursor</strong></summary>

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "faster-fixes": {
      "url": "https://www.faster-fixes.com/api/mcp",
      "headers": {
        "Authorization": "Bearer ${env:FASTER_FIXES_TOKEN}"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Windsurf</strong></summary>

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "faster-fixes": {
      "serverUrl": "https://www.faster-fixes.com/api/mcp",
      "headers": {
        "Authorization": "Bearer ${env:FASTER_FIXES_TOKEN}"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Codex</strong></summary>

Add to `.codex/config.toml`:

```toml
[mcp_servers.faster-fixes]
url = "https://www.faster-fixes.com/api/mcp"
bearer_token_env_var = "FASTER_FIXES_TOKEN"
```

</details>

<details>
<summary><strong>Gemini CLI</strong></summary>

Add to `.gemini/settings.json`:

```json
{
  "mcpServers": {
    "faster-fixes": {
      "httpUrl": "https://www.faster-fixes.com/api/mcp",
      "headers": {
        "Authorization": "Bearer $FASTER_FIXES_TOKEN"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Zed</strong></summary>

Add to `~/.config/zed/settings.json`, with your token in place of `ff_api_xxx`:

```json
{
  "context_servers": {
    "faster-fixes": {
      "url": "https://www.faster-fixes.com/api/mcp",
      "headers": {
        "Authorization": "Bearer ff_api_xxx"
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Clients that only launch local processes</strong></summary>

The [`@fasterfixes/mcp`](https://www.npmjs.com/package/@fasterfixes/mcp) package relays the same server over stdio. It needs Node.js 20 or later:

```json
{
  "mcpServers": {
    "faster-fixes": {
      "command": "npx",
      "args": ["-y", "@fasterfixes/mcp"],
      "env": {
        "FASTER_FIXES_TOKEN": "ff_api_xxx"
      }
    }
  }
}
```

</details>

By default, the tools cover every project your credential reaches. To set a default project, add `?project=proj_your_project_id` to the URL. See the [MCP setup guide](https://faster-fixes.com/docs/mcp/setup).

## Self-Hosting

You can run the full stack on your own infrastructure. The repository includes a `docker-compose.yml` with the app, PostgreSQL and a self-hosted Inngest server. See the [self-hosting guide](https://faster-fixes.com/docs/self-hosting).

## Built With

- [Next.js](https://nextjs.org): app framework
- [React](https://react.dev): UI library
- [Prisma](https://prisma.io): database ORM
- [tRPC](https://trpc.io): type-safe API layer
- [Hono](https://hono.dev): REST API
- [Tailwind CSS](https://tailwindcss.com): styling
- [Better Auth](https://better-auth.com): authentication
- [Stripe](https://stripe.com): billing
- [Inngest](https://inngest.com): background jobs
- [Turborepo](https://turbo.build): monorepo tooling

## Contributing

Contributions are welcome. Read the [contributing guide](./CONTRIBUTING.md) for the development setup and what a pull request needs.

## License

This repository is licensed under the [GNU AGPLv3 License](./LICENSE).

The widget packages (`@fasterfixes/widget`, `@fasterfixes/react`, `@fasterfixes/vue`, `@fasterfixes/angular`, `@fasterfixes/svelte`, `@fasterfixes/core`) and the MCP bridge (`@fasterfixes/mcp`) are licensed under MIT for unrestricted use in your applications.
