import { Button } from "@workspace/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

type SetupStep = { label: string; body: string };

const linkClassName =
  "text-foreground underline underline-offset-4 hover:no-underline";

export const mcpSetupSteps: SetupStep[] = [
  {
    label: "Add the server's URL",
    body: "Add the server's URL to Claude Code, a Claude app or VS Code, and install nothing. A project is optional: without one, the agent covers every project of your organization.",
  },
  {
    label: "Sign in and choose what it may do",
    body: "Your client opens Faster Fixes in the browser. Sign in, pick the organization, and check what the agent may do. It acts as you, within your role.",
  },
  {
    label: "Fetch, fix, resolve",
    body: 'Ask your agent to "fix feedback" and it runs the full loop: pull new items, fix the code, mark each resolved. Or call the tools directly.',
  },
];

const installCommand = `claude mcp add --transport http faster-fixes \\
  https://www.faster-fixes.com/api/mcp`;

export function McpHowItWorksSection() {
  return (
    <section className="w-full py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-2xl text-center">
          <p className="mb-3 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
            How it works
          </p>
          <h2 className="text-3xl font-bold md:text-4xl">
            Add it to your agent in one command
          </h2>
        </div>

        <ol className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-3">
          {mcpSetupSteps.map((step, i) => (
            <li
              key={step.label}
              className="flex gap-4 rounded-xl border bg-muted/30 p-6"
            >
              <span className="font-mono text-sm text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="font-semibold">{step.label}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mx-auto mt-10 max-w-3xl">
          <p className="mb-2 text-sm font-semibold text-muted-foreground">
            Claude Code
          </p>
          <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-sm text-muted-foreground">
            <code>{installCommand}</code>
          </pre>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Then run <code>/mcp</code> in Claude Code and sign in. Autonomous
            agents, CI, and clients that cannot sign in, such as Cursor and
            Windsurf,{" "}
            <Link
              href={"/docs/mcp/setup#connect-with-an-api-token" as Route}
              className={linkClassName}
            >
              connect with an API token
            </Link>
            .
          </p>
        </div>

        <div className="mt-10 flex justify-center">
          <Button asChild size="lg">
            <Link href={"/docs/mcp/setup" as Route}>
              Full setup guide
              <ArrowRightIcon />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
