# Project Overview

Faster Fixes is a developer-focused tool that turns client feedback on websites and videos into agent-ready bug reports. Domain terms (Feedback, Reviewer, Recording, Tracker…) are defined in `CONTEXT.md`.

## Problem

During the **review / QA phase of a project**, clients often send feedback in messy ways:

- Long WhatsApp or Slack messages
- Multiple screenshots without context
- Bullet lists of issues
- Vague UI/UX comments
- No link to the exact page or element

Developers then have to:

1. Understand the feedback
2. Find the correct page
3. Reproduce the issue
4. Rephrase it as a technical task
5. Create a ticket
6. Implement the fix

This creates **friction, lost time, and mental overhead**.

## Solution

Faster Fixes simplifies the workflow between **clients and developers**. It provides:

1. **A website Widget** where Reviewers click an element or drag over an area and leave a comment. It installs through a framework Embed (React, Vue, Angular, Svelte) or the script embed on any other site. Every Embed wraps the same vanilla Widget (ADR-0016).
2. **Narrated Recordings**: on desktop, a Reviewer can record the page while explaining the problem out loud. The voice is transcribed automatically (EU sub-processor, ADR-0028), and the first sentence stands in as the title when there is no written note.
3. **Automatic context capture** on every Feedback:
   - Screenshot, with the Selection frame drawn over it
   - Automatic Recording: a DOM replay of up to about a minute before the Selection (ADR-0021), never holding typed values (ADR-0022)
   - Diagnostic Trail: console and network history (ADR-0009)
   - Page URL, DOM selector and element description, React component tree and source file (on React sites)
   - Browser, OS and viewport metadata
   - Custom metadata declared by the site (ADR-0018)
4. **Video review**: a User uploads a video into a Project and shares an unguessable Share link. Reviewers annotate an instant or time range, optionally a point or area on the frame. Video Feedback flows into the same inbox (ADR-0019, ADR-0020).
5. **A developer dashboard**: an inbox and a Task board per Project, with Status columns, Rank ordering, Archive and Restore, and a copy-as-markdown action per Feedback or selection.
6. **An agent surface**: the agent API and the MCP server (`@fasterfixes/mcp`), authenticated by an organization-scoped Agent token, plus the `fix-feedback` Agent Skill.
7. **Integrations**: four Trackers (GitHub Issues, Linear, Jira, Trello) that mirror Feedback as Issues with two-way status sync, and one Notification channel (Slack).

The key idea is to transform:

> **messy client feedback → agent-ready bug report → AI-assisted fix**

## Developer Workflow

The product is designed for **developer-first workflows** with two paths to consume feedback.

### Manual workflow (dashboard)

1. A Reviewer leaves Feedback on the website through the Widget, or on a Video through its Share link.
2. Faster Fixes captures the full context.
3. The developer triages it on the Task board and copies it as structured markdown.
4. The developer pastes the markdown into an AI coding agent.
5. The agent locates the relevant code and fixes the issue.

### MCP workflow (terminal-native)

1. A Reviewer leaves Feedback.
2. The developer asks their AI coding agent to check for new feedback: the agent calls the Faster Fixes MCP server.
3. The MCP returns structured markdown with all context: location, comment or transcript, Recording timeline, Diagnostic Trail, Custom metadata, Screenshot.
4. The agent locates the relevant code and fixes the issue.
5. The agent marks the Feedback as resolved through the MCP. The Status actor is recorded as the Agent, so Notification channels can tell an agent fix from a human one.

The MCP server works with any harness that supports the Model Context Protocol (Claude Code, Cursor, Windsurf, VS Code…). It exposes five tools:

- `list_feedbacks`: list Feedback, filtered by Status.
- `get_feedback`: one Feedback with its full context.
- `list_videos`: the Project's Videos.
- `update_feedback_status`: move a Feedback to another Status.
- `create_feedbacks`: import Feedback in bulk, for example from a BugHerd or Marker.io export.

The `fix-feedback` Agent Skill, installed with `npx skills add`, teaches the agent the full loop: fetch every page, those Awaiting reply first, mark in progress, fix, mark resolved, summarize. When a Feedback is too vague and the token allows a Reply, it asks the Reviewer one plain question instead of skipping it.

The agent API is rate limited per Plan as an abuse backstop, not a monetization lever (ADR-0007). It enables unattended automation, such as a scheduled task that fetches new Feedback, fixes it and opens pull requests.

## Integrations

An Integration is either a **Tracker** (two-way mirror) or a **Notification channel** (one-way announce). Each has one org-level Installation and at most one Project link per Project (ADR-0014). Tracker tokens are encrypted at rest (ADR-0003).

Faster Fixes is the source of truth: each Issue link records its Mirrored Status, the Tracker converges to the Feedback's Status, and a Tracker-side change moves the Feedback only when the Issue's state actually changed (ADR-0025). Issue creation is automatic on submission, or manual from the inbox. Created Issues carry the full context.

| Integration | Auth                                    | Scope         | Status mapping                                          |
| ----------- | --------------------------------------- | ------------- | ------------------------------------------------------- |
| GitHub      | GitHub App installation                 | Repository    | Open / closed, with `completed` or `not_planned` reason |
| Linear      | OAuth, `actor=app` (ADR-0002)           | Team          | Linear state types, so custom workflows work            |
| Jira Cloud  | OAuth 3LO, user-bound tokens (ADR-0008) | Jira project  | Status categories; only crossing Done moves the Issue   |
| Trello      | Member authorization                    | Trello board  | Lists mapped to Statuses per Project link (ADR-0024)    |
| Slack       | Custom bot install OAuth (ADR-0006)     | Slack channel | Notification channel only: no Issue, no sync back       |

An Installation whose authorization was refused or revoked is marked **Reconnect required** until a User re-authorizes it. Setup and exact mappings per Tracker are documented in `apps/web/src/content/docs/(documentation)/integrations/`.

## Plans

| Plan   | Projects  | Members   | Feedback  | Videos    | Narrated Recordings       | Integrations |
| ------ | --------- | --------- | --------- | --------- | ------------------------- | ------------ |
| Free   | 1         | 1         | 20        | 1         | 5 in total, 1 min each    | None         |
| Pro    | 5         | 5         | Unlimited | Unlimited | 50 per month, 3 min each  | All          |
| Agency | Unlimited | Unlimited | Unlimited | Unlimited | 200 per month, 5 min each | All          |

Video storage and file size are also capped per Plan. Paid Plans include a white-label Widget. A self-hosted instance (AGPL-3.0) always resolves to the top Plan, with no Video or narrated Recording limits. The `@fasterfixes/*` packages are MIT. The source of truth is `PLAN_LIMITS` in `apps/web/src/app/_domains/subscription/_helpers/subscription-plans.ts`.

## Target Users

Primary users are:

- Freelance developers
- Small web agencies
- Teams building SaaS or web applications

Typical stack:

- React / Next.js, Vue / Nuxt, Angular, Svelte / SvelteKit, or no-code sites (WordPress, Webflow)
- Vercel
- GitHub
- Linear / Jira / Trello, Slack

Their clients are usually **non-technical stakeholders**. A detailed profile is in `docs/product/icp.md`.

## Design Philosophy

The product follows these principles:

- **Developer-first**
- **Simple for non-technical clients**: no account, no training
- **Minimal friction**
- **Agent-ready output**
- **Privacy by default**: typed values are never recorded, sites can mask or block content, and the voice leaves only to an EU sub-processor.

It should feel closer to a **developer tool** than a heavy project management system.

## Future Possibilities

In the future, the system could evolve to include:

- **AI-powered task transformation**: summarizing feedback, clarifying vague comments, categorizing issues (bug, UI tweak, content change).
- **More integrations**: other Trackers and Notification channels, and outbound webhooks.
- **Autonomous workflows**: end-to-end pipelines where feedback automatically triggers an AI coding agent to produce a fix and open a pull request.
