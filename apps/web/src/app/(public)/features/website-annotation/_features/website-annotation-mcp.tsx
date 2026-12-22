import type { Route } from "next";
import Link from "next/link";
import { BoardMatchesBranchAnimation } from "../_components/illustrations/board-matches-branch-animation";
import { SectionBody } from "../../_components/section-body";
import { SectionHeading } from "../../_components/section-heading";

const mcpSetupCommand = `claude mcp add --transport http faster-fixes \\
  https://www.faster-fixes.com/api/mcp`;

export function WebsiteAnnotationMcp() {
  return (
    <section className="w-full bg-muted/50 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <SectionHeading>
          Let your coding agent read the feedback through MCP
        </SectionHeading>

        {/* Animation spans both rows on desktop and sits between them on mobile. */}
        <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-x-16 lg:gap-y-14">
          <SectionBody>
            <p>
              <span className="text-foreground">
                The report is written to be read twice: once by you, once by an
                agent.
              </span>{" "}
              Through the{" "}
              <Link href={"/integrations/mcp" as Route}>MCP server</Link> your
              coding agent calls <code>list_feedbacks</code>, filters by{" "}
              <code>status</code> and <code>page_url</code>, and receives
              agent-readable markdown with the full repro bundle on every item.
              It edits the code, then calls <code>update_feedback</code> to move
              the item from new to in progress to resolved, so the board matches
              the branch.
            </p>
            <p>
              <code>create_feedbacks</code> imports up to 100 items per call
              from a CSV or JSON export, atomically and without opening an issue
              per row.
            </p>
          </SectionBody>

          <div className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <BoardMatchesBranchAnimation />
          </div>

          <div>
            <h3 className="text-lg font-medium">
              Setup is one URL and a sign-in, nothing to install.
            </h3>
            <div className="mt-4 overflow-hidden rounded-2xl border bg-background">
              <div className="border-b px-5 py-3 font-mono text-xs text-muted-foreground">
                Claude Code
              </div>
              <pre className="overflow-x-auto px-5 py-4 font-mono text-sm leading-relaxed">
                <code>{mcpSetupCommand}</code>
              </pre>
            </div>
            <SectionBody className="mt-5 text-base">
              <p>
                In Claude Code, a Claude app or VS Code, you sign in to Faster
                Fixes in the browser and choose what the agent may do. It acts
                as you, never with more than your role allows. Autonomous
                agents, CI, Cursor, Windsurf, Codex, Gemini CLI and Zed use an
                API token instead, and a stdio bridge serves clients that only
                launch a process. Each is covered in the{" "}
                <Link href={"/docs/mcp/setup" as Route}>MCP setup docs</Link>.
                No tool deletes anything, and you end a connection or revoke a
                token from the dashboard without a redeploy. The server works on
                the Free plan, and a self-hosted instance serves it at its own
                address.
              </p>
            </SectionBody>
          </div>
        </div>
      </div>
    </section>
  );
}
