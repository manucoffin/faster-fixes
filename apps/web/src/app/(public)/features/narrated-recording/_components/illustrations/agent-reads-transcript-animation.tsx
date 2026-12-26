import { McpCall } from "../../../../(home)/_features/context/context-illustrations";
import {
  createAgentTerminal,
  Field,
} from "../../../actionable-bug-reports/_components/illustrations/agent-terminal-kit";

const CYCLE = 16;

// Percentages of the cycle. Each tool call shows its head first, then its
// output once the call returns; a call's long output folds into a one-line
// summary when the next step starts, as agent terminals do. The agent marks
// the spoken sentence in the transcript at MARK, then quotes it at QUOTE.
const PROMPT = 2;
const LIST = 7;
const LIST_OUT = 11;
const GET = 22;
const GET_OUT = 26;
const MARK = 36;
const QUOTE = 45;
const EDIT = 57;
const EDIT_OUT = 61;
const RESOLVED = 71;
const RESOLVED_OUT = 75;
const RESET = 92;

const QUOTE_MARK = "oklch(from var(--color-primary) l c h / 0.4)";

const FEEDBACK_ID = "7b2e4d10";
const FIRST_SENTENCE = "I want to move to the Pro plan.";
const QUOTED_SENTENCE = "I click Upgrade on the Pro plan and nothing happens.";

const ARIA_LABEL = `Animation showing a Claude Code session connected to the Faster Fixes MCP server. The agent calls list_feedbacks and receives a Feedback with a narrated Recording, as markdown. It calls get_feedback and reads the transcript and the Timeline: a click on Upgrade, a console TypeError, then the client saying "${QUOTED_SENTENCE}". The agent quotes that sentence, edits src/components/pricing-card.tsx, then calls update_feedback_status to mark the Feedback resolved.`;

const {
  keyframes,
  reducedMotionStyles,
  Reveal,
  StepHead,
  StepOutput,
  Heading,
  Session,
} = createAgentTerminal({
  prefix: "nr-agent",
  cycle: CYCLE,
  reset: RESET,
  maxHeight: "16em",
  headingMarkClassName:
    "text-[color:oklch(from_var(--color-primary)_0.78_c_h)]",
  feedbackId: FEEDBACK_ID,
  blocks: [
    { name: "prompt", from: PROMPT },
    { name: "list", from: LIST },
    { name: "list-out", from: LIST_OUT, until: GET },
    { name: "list-sum", from: GET },
    { name: "get", from: GET },
    { name: "get-out", from: GET_OUT, until: QUOTE },
    { name: "get-sum", from: QUOTE },
    { name: "quote", from: QUOTE },
    { name: "edit", from: EDIT },
    { name: "edit-out", from: EDIT_OUT },
    { name: "status", from: RESOLVED },
    { name: "status-out", from: RESOLVED_OUT },
  ],
  dots: [
    { name: "list", from: LIST, done: LIST_OUT },
    { name: "get", from: GET, done: GET_OUT },
    { name: "edit", from: EDIT, done: EDIT_OUT },
    { name: "status", from: RESOLVED, done: RESOLVED_OUT },
  ],
});

const styles = `
${keyframes}

@keyframes nr-agent-mark {
  0%, ${MARK}% { background-color: transparent; }
  ${MARK + 3}%, 100% { background-color: ${QUOTE_MARK}; }
}
.nr-agent-mark { animation: nr-agent-mark ${CYCLE}s ease infinite; }

@media (prefers-reduced-motion: reduce) {
  ${reducedMotionStyles}
  .nr-agent-mark { animation: none; background-color: ${QUOTE_MARK}; }
}
`;

function ListOutput() {
  return (
    <StepOutput block="list-out">
      <div className="flex min-w-0 flex-col text-zinc-400">
        <Heading level={1}>Feedback {FEEDBACK_ID}</Heading>
        <Field label="Page URL">https://yourapp.com/pricing</Field>
        <Heading level={2}>What&apos;s wrong</Heading>
        <span className="truncate">The Reviewer wrote no note.</span>
        <Field label="Narrated recording">
          12 s, 5 steps. First sentence: &quot;{FIRST_SENTENCE}&quot;
        </Field>
        <span className="truncate text-zinc-600">+ 1 more Feedback</span>
      </div>
    </StepOutput>
  );
}

const TIMELINE = [
  {
    at: "0.3 s",
    tag: "GET",
    text: "/api/plans → 200 (84ms)",
    tone: "text-zinc-400",
  },
  {
    at: "3.9 s",
    tag: null,
    text: 'click button "Upgrade" (#plan-pro .upgrade)',
    tone: "text-zinc-400",
  },
  {
    at: "3.9 s",
    tag: "error",
    text: "TypeError: plan.stripe is undefined",
    tone: "text-red-300",
  },
  {
    at: "4.6 s",
    tag: null,
    text: `said "${QUOTED_SENTENCE}"`,
    tone: "text-[color:oklch(from_var(--color-primary)_0.78_c_h)]",
  },
] as const;

function GetOutput() {
  return (
    <StepOutput block="get-out">
      <div className="flex min-w-0 flex-col text-zinc-400">
        <Heading level={2}>What&apos;s wrong</Heading>
        <span className="truncate">Said in the narrated Recording:</span>
        <p className="my-0.5 border-l-2 border-primary pl-2 text-zinc-200">
          {FIRST_SENTENCE}{" "}
          <span className="nr-agent-mark rounded-[2px] box-decoration-clone">
            {QUOTED_SENTENCE}
          </span>
        </p>
        <Heading level={2}>Timeline</Heading>
        {TIMELINE.map(({ at, tag, text, tone }) => (
          <span key={text} className="flex min-w-0 gap-1.5">
            <span className="w-[6ch] shrink-0 text-right text-zinc-600">
              {at}
            </span>
            <span className={`truncate ${tone}`}>
              {tag ? <span className="text-amber-300/90">`{tag}`</span> : null}
              {tag ? " " : null}
              {text}
            </span>
          </span>
        ))}
      </div>
    </StepOutput>
  );
}

// The agent's own message, which wraps instead of truncating: the quoted
// sentence is the point of the illustration.
function QuoteMessage() {
  return (
    <Reveal block="quote">
      <div className="flex min-w-0 gap-2">
        <span className="shrink-0 text-zinc-200">⏺</span>
        <p className="min-w-0 text-zinc-300">
          The client said{" "}
          <span className="rounded-[2px] bg-primary/45 box-decoration-clone px-0.5 text-zinc-50">
            &quot;{QUOTED_SENTENCE}&quot;
          </span>{" "}
          The same click logs TypeError: plan.stripe is undefined.
        </p>
      </div>
    </Reveal>
  );
}

function EditOutput() {
  return (
    <StepOutput block="edit-out">
      <span className="truncate rounded-[2px] bg-red-500/10 px-1 text-red-300">
        31 - checkout({"{"} priceId: plan.stripe.priceId {"}"})
      </span>
      <span className="truncate rounded-[2px] bg-emerald-500/10 px-1 text-emerald-300">
        31 + checkout({"{"} priceId: plan.billing.priceId {"}"})
      </span>
    </StepOutput>
  );
}

export function AgentReadsTranscriptAnimation() {
  return (
    <Session ariaLabel={ARIA_LABEL} styles={styles}>
      <StepHead block="list">
        <McpCall tool="list_feedbacks" args={`(status: "new")`} />
      </StepHead>
      <ListOutput />
      <StepOutput block="list-sum">
        <span className="truncate text-zinc-500">2 Feedbacks, as markdown</span>
      </StepOutput>

      <StepHead block="get">
        <McpCall
          tool="get_feedback"
          args={`(feedback_id: "${FEEDBACK_ID}…")`}
        />
      </StepHead>
      <GetOutput />
      <StepOutput block="get-sum">
        <span className="truncate text-zinc-500">
          Transcript, Timeline, Screenshot
        </span>
      </StepOutput>

      <QuoteMessage />

      <StepHead block="edit">
        <span className="font-semibold">Update</span>
        <span className="text-zinc-400">(src/components/pricing-card.tsx)</span>
      </StepHead>
      <EditOutput />
    </Session>
  );
}
