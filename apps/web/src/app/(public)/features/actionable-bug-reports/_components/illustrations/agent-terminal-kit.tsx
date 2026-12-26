import type { ReactNode } from "react";
import {
  ClaudeCodeInput,
  ClaudeCodeWelcome,
  McpCall,
} from "../../../../(home)/_features/context/context-illustrations";
import { TerminalFrame } from "../../../../(home)/_features/how-it-works/flow-animations";

const FADE = 4;
const HIDDEN = "opacity: 0; max-height: 0;";

const ZINC_500 = "rgb(113 113 122)";
const EMERALD_400 = "rgb(52 211 153)";

type Block = {
  name: string;
  from: number;
  // Omitted when the block stays until the reset.
  until?: number;
};

// The step dot stays grey while the call runs and turns green when it returns.
type Dot = {
  name: string;
  from: number;
  done: number;
};

type AgentTerminalOptions = {
  // Of every class and keyframe name.
  prefix: string;
  // In seconds. The other times are percentages of it.
  cycle: number;
  reset: number;
  // Taller than any block, in em so it follows the font size.
  maxHeight: string;
  headingMarkClassName: string;
  feedbackId: string;
  blocks: Block[];
  dots: Dot[];
};

type BlockProps = {
  block: string;
  children: ReactNode;
};

type FieldProps = {
  label: string;
  children: ReactNode;
};

type HeadingProps = {
  level: 1 | 2;
  children: ReactNode;
};

type SessionProps = {
  ariaLabel: string;
  styles: string;
  children: ReactNode;
};

/** The parts of an animated Claude Code session whose lines appear, fold and turn green on the given times. */
export function createAgentTerminal({
  prefix,
  cycle,
  reset,
  maxHeight,
  headingMarkClassName,
  feedbackId,
  blocks,
  dots,
}: AgentTerminalOptions) {
  const shown = `opacity: 1; max-height: ${maxHeight};`;

  function blockKeyframes({ name, from, until }: Block) {
    const end =
      until === undefined
        ? `${reset}% { ${shown} }\n  100% { opacity: 0; max-height: ${maxHeight}; }`
        : `${until}% { ${shown} }\n  ${until + FADE}%, 100% { ${HIDDEN} }`;
    return `@keyframes ${prefix}-${name} {
  0%, ${from}% { ${HIDDEN} }
  ${from + FADE}% { ${shown} }
  ${end}
}
.${prefix}-${name} { ${HIDDEN} overflow: hidden; animation: ${prefix}-${name} ${cycle}s ease infinite; }`;
  }

  function dotKeyframes({ name, from, done }: Dot) {
    return `@keyframes ${prefix}-dot-${name} {
  0%, ${from}% { color: ${ZINC_500}; }
  ${done - 1}% { color: ${ZINC_500}; }
  ${done}%, 100% { color: ${EMERALD_400}; }
}
.${prefix}-dot-${name} { color: ${ZINC_500}; animation: ${prefix}-dot-${name} ${cycle}s step-end infinite; }`;
  }

  const selectors = (parts: { name: string }[], infix = "") =>
    parts.map(({ name }) => `.${prefix}-${infix}${name}`).join(", ");

  // The outer element folds to zero height, so its spacing lives on the inner one.
  function Reveal({ block, children }: BlockProps) {
    return (
      <div className={`${prefix}-${block}`}>
        <div className="pt-1.5 sm:pt-2">{children}</div>
      </div>
    );
  }

  function StepHead({ block, children }: BlockProps) {
    return (
      <Reveal block={block}>
        <div className="flex min-w-0 gap-2">
          <span className={`${prefix}-dot-${block} shrink-0`}>⏺</span>
          <span className="min-w-0 truncate text-zinc-200">{children}</span>
        </div>
      </Reveal>
    );
  }

  function StepOutput({ block, children }: BlockProps) {
    return (
      <div className={`${prefix}-${block}`}>
        <div className="flex min-w-0 gap-2 pl-3 sm:pl-4">
          <span className="shrink-0 text-zinc-600">⎿</span>
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
        </div>
      </div>
    );
  }

  function Heading({ level, children }: HeadingProps) {
    return (
      <span className="truncate font-semibold text-zinc-200">
        <span className={headingMarkClassName}>{"#".repeat(level)}</span>{" "}
        {children}
      </span>
    );
  }

  // The whole illustration: the prompt, the given steps, then the call that
  // marks the Feedback resolved.
  function Session({ ariaLabel, styles, children }: SessionProps) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        className="flex aspect-[5/4] w-full flex-col [&>div]:min-h-0 [&>div]:flex-1"
      >
        <style dangerouslySetInnerHTML={{ __html: styles }} />
        <TerminalFrame
          title="~/yourapp"
          contentClassName="flex min-h-0 flex-1 flex-col gap-2 px-2.5 pt-2 pb-2.5 font-mono text-[9px] leading-normal sm:gap-3 sm:px-4 sm:pb-4 sm:text-[11px] sm:leading-relaxed"
        >
          <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_0.5rem)]">
            {/* At least as tall as the area so lines start at the top, and
                anchored to its bottom once taller, so the welcome box and the
                oldest lines scroll out of view. */}
            <div className="flex min-h-full shrink-0 flex-col">
              <ClaudeCodeWelcome />
              <Reveal block="prompt">
                <div className="flex min-w-0 gap-2 text-zinc-400">
                  <span className="shrink-0">&gt;</span>
                  <span className="truncate">
                    Fix the new feedback on /pricing
                  </span>
                </div>
              </Reveal>

              {children}

              <StepHead block="status">
                <McpCall
                  tool="update_feedback_status"
                  args={`(status: "resolved")`}
                />
              </StepHead>
              <StepOutput block="status-out">
                <span className="truncate text-emerald-400/90">
                  Feedback {feedbackId}… status updated to &quot;resolved&quot;.
                </span>
              </StepOutput>
            </div>
          </div>
          <ClaudeCodeInput className="shrink-0" />
        </TerminalFrame>
      </div>
    );
  }

  return {
    keyframes: [...blocks.map(blockKeyframes), ...dots.map(dotKeyframes)].join(
      "\n",
    ),
    // Goes inside the reduced-motion media query.
    reducedMotionStyles: `${selectors(blocks.filter(({ until }) => until === undefined))} { animation: none; ${shown} }
  ${selectors(blocks.filter(({ until }) => until !== undefined))} { animation: none; ${HIDDEN} }
  ${selectors(dots, "dot-")} { animation: none; color: ${EMERALD_400}; }`,
    Reveal,
    StepHead,
    StepOutput,
    Heading,
    Session,
  };
}

export function Field({ label, children }: FieldProps) {
  return (
    <span className="truncate">
      <span className="font-semibold text-zinc-300">**{label}:**</span>{" "}
      {children}
    </span>
  );
}
