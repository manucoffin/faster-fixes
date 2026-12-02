import { Button } from "@workspace/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { SectionBody } from "../../_components/section-body";
import { SectionHeading } from "../../_components/section-heading";
import { TranscriptSyncAnimation } from "../_components/illustrations/transcript-sync-animation";
import { AgentReadsTranscriptAnimation } from "../_components/illustrations/agent-reads-transcript-animation";

export function NarratedRecordingTranscript() {
  return (
    <section className="w-full py-20 md:py-28">
      <div className="container mx-auto px-4">
        <SectionHeading>
          The voice becomes text your agent can read
        </SectionHeading>

        <div className="mt-12 flex flex-col gap-20 md:gap-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <h3 className="text-xl font-medium tracking-tight">
                A transcript synced to the replay
              </h3>
              <SectionBody className="mt-4">
                <p>
                  The voice is transcribed automatically, sentence by sentence,
                  each one on the Recording&apos;s clock: you read the complaint
                  next to the click it describes. The spoken language is
                  detected, so clients speak the language they are comfortable
                  with.
                </p>
                <p>
                  When the client wrote no note, the first sentence becomes the
                  title of the report. That sentence is all a{" "}
                  <Link href={"/integrations/github" as Route}>
                    GitHub issue
                  </Link>{" "}
                  or a Slack message receives: the audio and the full transcript
                  stay in Faster Fixes.
                </p>
              </SectionBody>
            </div>

            <div className="lg:order-first">
              <TranscriptSyncAnimation />
            </div>
          </div>

          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <h3 className="text-xl font-medium tracking-tight">
                Your coding agent reads what the client said
              </h3>
              <SectionBody className="mt-4">
                <p>
                  Through the MCP server, Claude Code, Codex, Cursor or any MCP
                  client receives each narrated report as markdown: the full
                  transcript, the Recording as a step-by-step timeline, the
                  console and network logs and the screenshot. It reads the
                  client&apos;s own words rather than a paraphrase, finds the
                  code, makes the fix and marks the report resolved.
                </p>
              </SectionBody>

              <Button asChild className="mt-8">
                <Link href={"/integrations/mcp" as Route}>
                  Set up the MCP server
                  <ArrowRightIcon />
                </Link>
              </Button>
            </div>

            <AgentReadsTranscriptAnimation />
          </div>
        </div>
      </div>
    </section>
  );
}
