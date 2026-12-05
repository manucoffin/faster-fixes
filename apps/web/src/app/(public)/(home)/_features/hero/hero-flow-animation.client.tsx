"use client";

import { CodexIcon } from "@workspace/ui/components/icons/codex-icon";
import { CursorIcon } from "@workspace/ui/components/icons/cursor-icon";
import { GeminiIcon } from "@workspace/ui/components/icons/gemini-icon";
import { McpIcon } from "@workspace/ui/components/icons/mcp-icon";
import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { HeroFlowPage } from "./hero-flow-page";
import { HeroFlowTerminal } from "./hero-flow-terminal";
import { FINAL_FRAME, T } from "./hero-flow-timeline";

const ARIA_LABEL =
  "Animation showing a client pinning two comments on a website, then a Claude Code session connected to the Faster Fixes MCP server. The agent calls list_feedbacks, edits a file for each Feedback and calls update_feedback_status to mark it resolved, and each pin turns green.";

const OTHER_AGENTS = [
  { label: "Cursor,", Icon: CursorIcon },
  { label: "Codex,", Icon: CodexIcon },
  { label: "Gemini CLI", Icon: GeminiIcon },
] as const;

export function HeroFlowAnimation() {
  const reducedMotion = useReducedMotion();

  return (
    <div className="flex w-full flex-col gap-4">
      <style dangerouslySetInnerHTML={{ __html: heroAnimStyles }} />
      {reducedMotion ? <FlowFrame elapsed={FINAL_FRAME} /> : <AnimatedFlow />}

      <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
        <span>Also works with</span>
        {OTHER_AGENTS.map(({ label, Icon }) => (
          <span key={label} className="inline-flex items-center gap-1">
            <Icon className="size-3.5 shrink-0" />
            {label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          and any
          <McpIcon className="size-3.5 shrink-0" />
          MCP client.
        </span>
      </p>
    </div>
  );
}

function AnimatedFlow() {
  const elapsed = useElapsed(T.loop, 50);

  return <FlowFrame elapsed={elapsed} />;
}

type FlowFrameProps = {
  elapsed: number;
};

function FlowFrame({ elapsed }: FlowFrameProps) {
  return (
    <div
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      role="img"
      aria-label={ARIA_LABEL}
    >
      <HeroFlowPage elapsed={elapsed} />
      <HeroFlowTerminal elapsed={elapsed} />
    </div>
  );
}

function useElapsed(loopMs: number, tickMs: number) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let id = 0;
    const tick = () => {
      setElapsed((performance.now() - start) % loopMs);
      id = window.setTimeout(tick, tickMs);
    };
    tick();
    return () => clearTimeout(id);
  }, [loopMs, tickMs]);
  return elapsed;
}

const heroAnimStyles = `
@keyframes hfa-pin-appear {
  0% { transform: translate(-50%, -50%) scale(0); opacity: 0; }
  60% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; }
  100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
}
@keyframes hfa-ring {
  0% { transform: translate(-50%, -50%) scale(0.6); opacity: 0.6; }
  100% { transform: translate(-50%, -50%) scale(3); opacity: 0; }
}
@keyframes hfa-blink { 50% { opacity: 0; } }
.hfa-pin { animation: hfa-pin-appear 300ms ease-out forwards; }
.hfa-ring { animation: hfa-ring 400ms ease-out forwards; }
.hfa-caret { display: inline-block; animation: hfa-blink 800ms steps(1) infinite; margin-left: 1px; }
@media (prefers-reduced-motion: reduce) {
  .hfa-pin, .hfa-ring { animation: none; }
}
`;
