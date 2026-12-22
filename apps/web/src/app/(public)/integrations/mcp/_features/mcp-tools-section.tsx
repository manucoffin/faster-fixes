import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

type Tool = {
  name: string;
  body: ReactNode;
  code: string;
};

// page_url filters on the full submission URL (the tool validates it as a URL);
// feedback IDs are UUIDs, not a prefixed format.
const tools: Tool[] = [
  {
    name: "list_feedbacks",
    body: "Fetch the feedback of every project the agent reaches, or of one. Filter by status, page URL or reviewer, and start with the people awaiting a reply. Each item comes as agent-readable Markdown with the full repro bundle.",
    code: 'list_feedbacks(\n  status="new",\n  sort="-awaiting_reply_since"\n)',
  },
  {
    name: "get_feedback",
    body: "Read one item in full: the screenshot as an image, the timeline of what the client did, and the conversation with the team.",
    code: 'get_feedback(\n  feedback_id="2a4f8c1e-9b3d-4c7a-8e21-5f6b0d9c1a2e"\n)',
  },
  {
    name: "update_feedback",
    body: "Move an item from new to in progress to resolved, so your dashboard reflects real progress as the agent works. A resolution can be emailed to the client, or kept silent.",
    code: 'update_feedback(\n  feedback_id="2a4f8c1e-9b3d-4c7a-8e21-5f6b0d9c1a2e",\n  status="resolved"\n)',
  },
  {
    name: "reply_to_reviewer",
    body: "When an item is too vague to fix, ask the client one precise question instead of guessing. Internal notes for the team are a separate tool, so you can approve those and confirm each reply.",
    code: 'reply_to_reviewer(\n  feedback_id="2a4f8c1e-9b3d-4c7a-8e21-5f6b0d9c1a2e",\n  body="Which button do you mean, Save or Publish?"\n)',
  },
  {
    name: "create_feedbacks",
    body: "Bulk-import up to 100 items per call from a parsed CSV or JSON export. The batch is atomic and deliberately skips integration fan-out, so importing 80 items won't auto-open 80 GitHub issues.",
    code: 'create_feedbacks(\n  feedbacks=[...],\n  source="bugherd",\n  reviewer_name="Imported feedback"\n)',
  },
];

export function McpToolsSection() {
  return (
    <section className="w-full bg-muted/50 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-2xl text-center">
          <p className="mb-3 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
            MCP tools
          </p>
          <h2 className="text-3xl font-bold md:text-4xl">
            Enough surface to run the whole loop
          </h2>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl grid-cols-1 gap-6">
          {tools.map((tool) => (
            <div
              key={tool.name}
              className="grid grid-cols-1 gap-6 rounded-xl border bg-background p-6 md:grid-cols-2 md:items-center"
            >
              <div>
                <h3 className="font-mono text-lg font-semibold">{tool.name}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  {tool.body}
                </p>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                <code>{tool.code}</code>
              </pre>
            </div>
          ))}
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-muted-foreground">
          Other tools list the projects and the team, create a project for a new
          client site, and invite its reviewers. See the{" "}
          <Link
            href={"/docs/mcp/tools" as Route}
            className="text-foreground underline underline-offset-4 hover:no-underline"
          >
            tool reference
          </Link>{" "}
          for every tool and parameter.
        </p>
      </div>
    </section>
  );
}
