import { McpCall } from "../../../../(home)/_features/context/context-illustrations";
import { createAgentTerminal, Field } from "./agent-terminal-kit";

const CYCLE = 14;

// Percentages of the cycle. Each tool call shows its head first, then its
// output once the call returns; a call's long output folds into a one-line
// summary when the next call starts, as agent terminals do.
const PROMPT = 2;
const LIST = 8;
const LIST_OUT = 13;
const GET = 26;
const GET_OUT = 31;
const EDIT = 50;
const EDIT_OUT = 55;
const RESOLVED = 68;
const RESOLVED_OUT = 73;
const RESET = 92;

const FEEDBACK_ID = "3f9c2a1e";

const ARIA_LABEL =
  "Animation showing a Claude Code session connected to the Faster Fixes MCP server. The agent calls list_feedbacks and receives the new Feedbacks as markdown, with the page URL, the DOM selector and the comment. It calls get_feedback on one and reads its Screenshot and its Timeline: a click on Upgrade, a failed request to /api/checkout and a console error. It edits src/components/plan-card.tsx, then calls update_feedback_status to mark the Feedback resolved.";

const {
  keyframes,
  reducedMotionStyles,
  StepHead,
  StepOutput,
  Heading,
  Session,
} = createAgentTerminal({
  prefix: "abr-agent",
  cycle: CYCLE,
  reset: RESET,
  maxHeight: "12em",
  headingMarkClassName: "text-indigo-400",
  feedbackId: FEEDBACK_ID,
  blocks: [
    { name: "prompt", from: PROMPT },
    { name: "list", from: LIST },
    { name: "list-out", from: LIST_OUT, until: GET },
    { name: "list-sum", from: GET },
    { name: "get", from: GET },
    { name: "get-out", from: GET_OUT, until: EDIT },
    { name: "get-sum", from: EDIT },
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

@media (prefers-reduced-motion: reduce) {
  ${reducedMotionStyles}
}
`;

function ListOutput() {
  return (
    <StepOutput block="list-out">
      <div className="flex min-w-0 flex-col text-zinc-400">
        <Heading level={1}>Feedback {FEEDBACK_ID}</Heading>
        <Field label="Page URL">https://yourapp.com/pricing</Field>
        <Field label="DOM selector">
          <span className="text-amber-300/90">`button.upgrade`</span>
        </Field>
        <Heading level={2}>What&apos;s wrong</Heading>
        <span className="truncate">Upgrade does nothing on click.</span>
        <Field label="Recording">4.6 s, 6 steps.</Field>
        <span className="truncate text-zinc-600">+ 1 more Feedback</span>
      </div>
    </StepOutput>
  );
}

const TIMELINE = [
  { at: "-4.2 s", text: 'click button "Upgrade"', tone: "text-zinc-400" },
  {
    at: "-4.1 s",
    text: "POST /api/checkout → 500",
    tone: "text-amber-300/90",
  },
  { at: "-4.0 s", text: "error priceId is undefined", tone: "text-red-300" },
  {
    at: "0.0 s",
    text: 'selection button "Upgrade"',
    tone: "text-indigo-300",
  },
] as const;

function ScreenshotThumbnail() {
  return (
    <div className="flex w-16 shrink-0 flex-col gap-1 sm:w-24">
      <div className="flex aspect-[4/3] flex-col gap-1 rounded-[3px] border border-zinc-700 bg-zinc-950 p-1 sm:p-1.5">
        <span className="h-1 w-[55%] rounded-[1px] bg-zinc-700" />
        <div className="flex flex-1 gap-1">
          <div className="flex flex-1 flex-col justify-end rounded-[2px] bg-zinc-800/70 p-0.5">
            <span className="h-1.5 rounded-[1px] bg-zinc-600" />
          </div>
          <div className="flex flex-1 flex-col justify-end rounded-[2px] bg-zinc-800/70 p-0.5">
            <span className="h-1.5 rounded-[1px] bg-zinc-200 ring-1 ring-indigo-400 ring-offset-1 ring-offset-zinc-900" />
          </div>
        </div>
      </div>
      <span className="truncate text-[8px] text-zinc-500 sm:text-[9px]">
        Screenshot
      </span>
    </div>
  );
}

function GetOutput() {
  return (
    <StepOutput block="get-out">
      <div className="flex min-w-0 gap-2 sm:gap-3">
        <ScreenshotThumbnail />
        <div className="flex min-w-0 flex-1 flex-col">
          <Heading level={2}>Timeline</Heading>
          {TIMELINE.map(({ at, text, tone }) => (
            <span key={at} className="flex min-w-0 gap-1.5">
              <span className="w-[6ch] shrink-0 text-right text-zinc-600">
                {at}
              </span>
              <span className={`truncate ${tone}`}>{text}</span>
            </span>
          ))}
        </div>
      </div>
    </StepOutput>
  );
}

function EditOutput() {
  return (
    <StepOutput block="edit-out">
      <span className="truncate rounded-[2px] bg-red-500/10 px-1 text-red-300">
        24 - priceId: plan.id,
      </span>
      <span className="truncate rounded-[2px] bg-emerald-500/10 px-1 text-emerald-300">
        24 + priceId: plan.priceId,
      </span>
    </StepOutput>
  );
}

export function AgentMcpSessionAnimation() {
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
          Markdown, Screenshot image, Timeline
        </span>
      </StepOutput>

      <StepHead block="edit">
        <span className="font-semibold">Update</span>
        <span className="text-zinc-400">(src/components/plan-card.tsx)</span>
      </StepHead>
      <EditOutput />
    </Session>
  );
}
