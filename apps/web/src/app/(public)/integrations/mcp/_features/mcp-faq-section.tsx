import type { FaqItem } from "@/app/_components/seo/faq-schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

type RichFaqItem = FaqItem & { content?: ReactNode };

type DocLinkProps = { href: Route; children: ReactNode };

function DocLink({ href, children }: DocLinkProps) {
  return (
    <Link
      href={href}
      className="text-foreground underline underline-offset-4 hover:no-underline"
    >
      {children}
    </Link>
  );
}

export const mcpFaqs: RichFaqItem[] = [
  {
    question: "Which AI coding agents does the MCP server support?",
    answer:
      "Claude Code, Cursor, Windsurf, VS Code (GitHub Copilot), Zed, Codex, Gemini CLI, and any other agent that speaks the Model Context Protocol. A client that connects to a URL reaches the server over HTTP with your API token and installs nothing. A client that only launches a local process uses the @fasterfixes/mcp bridge over stdio.",
  },
  {
    question: "Do I have to set a project?",
    answer:
      "No. Without a project, the agent works across every project the token covers, and each feedback item names its project. In the repository of one client, add ?project= to the server's URL, or set FASTER_FIXES_PROJECT for the bridge, so the agent reads that client's feedback first. It is a default, not a restriction: to keep an agent out of other projects, restrict the token.",
  },
  {
    question: "Do my clients need an account to use the MCP server?",
    answer:
      "No. The MCP server uses an API token of your organization, which you can restrict to the projects the agent works on. Clients never touch the agent or the token. They only use the Faster Fixes feedback widget on your site.",
  },
  {
    question: "Can I point the MCP server at a self-hosted instance?",
    answer:
      "Yes. A self-hosted instance serves the MCP server at /api/mcp on its own address, with no extra process or setting. Connect your agent to that URL, or set FASTER_FIXES_URL for the bridge, and the agent works against your own deployment with the tools of your instance's version.",
  },
  {
    question: "Is the MCP server available on the free plan?",
    answer:
      "Yes. API tokens and every tool are available on every plan, including the free Community edition. Each tool call counts against your plan's request budget, and bulk create is capped at your plan's feedback limit.",
  },
  {
    question: "How do I migrate existing feedback from another tool?",
    answer:
      "Export your current tool's data as CSV or JSON, parse it, and call create_feedbacks with up to 100 items per call. The batch is atomic and skips integration fan-out. Tag the source tool for traceability. Full instructions are in the API reference.",
    content: (
      <p className="text-lg text-muted-foreground md:text-xl">
        Export your current tool&apos;s data as CSV or JSON, parse it, and call{" "}
        <code>create_feedbacks</code> with up to 100 items per call. The batch
        is atomic and skips integration fan-out. Tag the source tool for
        traceability. Full instructions are in the{" "}
        <DocLink
          href={
            "/docs/api-reference/v2/feedback/create-feedback-batch" as Route
          }
        >
          API reference
        </DocLink>
        .
      </p>
    ),
  },
  {
    question: "Is the MCP server open source?",
    answer:
      "Yes. The server ships with the Faster Fixes app, open source under the AGPLv3 license, and the stdio bridge is published under the MIT license as @fasterfixes/mcp on npm. Inspect the source, fork it, or contribute.",
    content: (
      <p className="text-lg text-muted-foreground md:text-xl">
        Yes. The server ships with the Faster Fixes app, open source under the
        AGPLv3 license, and the stdio bridge is published under the MIT license
        as{" "}
        <a
          href="https://www.npmjs.com/package/@fasterfixes/mcp"
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground underline underline-offset-4 hover:no-underline"
        >
          @fasterfixes/mcp on npm
        </a>
        . Inspect the source, fork it, or contribute.
      </p>
    ),
  },
];

export function McpFaqSection() {
  return (
    <section className="w-full py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold md:text-4xl">
            Frequently asked questions
          </h2>
        </div>

        <div className="mx-auto mt-12 max-w-2xl">
          <Accordion type="single" collapsible>
            {mcpFaqs.map((faq) => (
              <AccordionItem key={faq.question} value={faq.question}>
                <AccordionTrigger className="text-lg md:text-xl">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent>
                  {faq.content ?? (
                    <p className="text-lg text-muted-foreground md:text-xl">
                      {faq.answer}
                    </p>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
