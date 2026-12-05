import type { ReactNode } from "react";
import { ClaudeCodeWelcome } from "../context/context-illustrations";
import { TerminalFrame } from "../how-it-works/flow-animations";
import { PINS, T, typedSubstring } from "./hero-flow-timeline";

const PROMPT = "Fix the new feedback";

// One edit and one status call per pin, in the order the agent runs them.
const FIXES = [
  {
    file: PINS[0].file,
    edit: T.edit1,
    editDone: T.edit1Done,
    status: T.status1,
    statusDone: T.fix1,
  },
  {
    file: PINS[1].file,
    edit: T.edit2,
    editDone: T.edit2Done,
    status: T.status2,
    statusDone: T.fix2,
  },
] as const;

type HeroFlowTerminalProps = {
  elapsed: number;
};

// The developer's side: a Claude Code session that reads the new Feedback over
// MCP, edits the files and marks each Feedback resolved.
export function HeroFlowTerminal({ elapsed }: HeroFlowTerminalProps) {
  const submitted = elapsed >= T.submit;
  const typed = submitted
    ? ""
    : typedSubstring(PROMPT, T.promptStart, T.promptEnd, elapsed);

  return (
    <TerminalFrame
      title="~/yourapp"
      contentClassName="flex h-[190px] flex-col gap-2 px-2.5 pt-2 pb-2.5 font-mono text-[9px] leading-normal sm:h-[256px] sm:gap-3 lg:h-[220px] sm:px-4 sm:pb-4 sm:text-[11px] sm:leading-relaxed"
    >
      <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_0.75rem)]">
        {/* At least as tall as the area so lines start at the top, and anchored
            to its bottom once taller, so the oldest lines scroll out of view. */}
        <div className="flex min-h-full shrink-0 flex-col gap-1.5 pt-3 sm:gap-2">
          <div className="hidden sm:block">
            <ClaudeCodeWelcome />
          </div>

          {submitted && (
            <div className="flex min-w-0 gap-2 text-zinc-400">
              <span className="shrink-0">&gt;</span>
              <span className="truncate">{PROMPT}</span>
            </div>
          )}

          {elapsed >= T.list && (
            <Step done={elapsed >= T.listDone}>
              <McpCall tool="list_feedbacks" />
            </Step>
          )}
          {elapsed >= T.listDone && (
            <div className="flex min-w-0 gap-2 pl-3 sm:pl-4">
              <span className="shrink-0 text-zinc-600">⎿</span>
              <span className="truncate text-zinc-500">2 Feedbacks</span>
            </div>
          )}

          {FIXES.map(({ file, edit, editDone, status, statusDone }) => (
            <div key={file} className="contents">
              {elapsed >= edit && (
                <Step done={elapsed >= editDone}>
                  <span className="font-semibold">Update</span>
                  <span className="text-zinc-400">({file})</span>
                </Step>
              )}
              {elapsed >= status && (
                <Step done={elapsed >= statusDone}>
                  <McpCall tool="update_feedback_status" />
                  {elapsed >= statusDone && (
                    <span className="text-emerald-400/90"> → resolved</span>
                  )}
                </Step>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-500 sm:py-2">
        <span>&gt;</span>
        <span className="truncate text-zinc-200">{typed}</span>
        <span className="h-3.5 w-1.5 shrink-0 bg-zinc-400" />
      </div>
    </TerminalFrame>
  );
}

type StepProps = {
  done: boolean;
  children: ReactNode;
};

// A tool call in Claude Code's `⏺` layout. The dot stays grey while the call
// runs and turns green when it returns.
function Step({ done, children }: StepProps) {
  return (
    <div className="flex min-w-0 gap-2">
      <span
        className={`shrink-0 ${done ? "text-emerald-400" : "text-zinc-500"}`}
      >
        ⏺
      </span>
      <span className="min-w-0 truncate text-zinc-200">{children}</span>
    </div>
  );
}

type McpCallProps = {
  tool: string;
};

function McpCall({ tool }: McpCallProps) {
  return (
    <>
      <span className="font-semibold">faster-fixes - {tool}</span>{" "}
      <span className="text-zinc-500">(MCP)</span>
    </>
  );
}
