import { TerminalFrame } from "@/app/(public)/(home)/_features/how-it-works/flow-animations";
import {
  CheckIcon,
  EyeIcon,
  Link2Icon,
  ListIcon,
  MessageSquareIcon,
  MicIcon,
  MousePointer2Icon,
  PlayIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

const CYCLE = 20;

// Percentages of the cycle. Step 1: the review link opens the site.
const LINK_CLICK = 7;
const SITE_OPEN = 9;
const TOOLBAR_IN = 13;
// Step 2: the Reviewer records and talks.
const STEP_2 = 19;
const TOOLBAR_CLICK = 21;
const MIC_CLICK = 25;
const START_CLICK = 30;
const ALLOW_CLICK = 34;
const RECORDING_START = ALLOW_CLICK + 1;
const CHOOSE_CLICK = 43;
const CHECKOUT = 45;
const SCROLL_START = 49;
const SCROLL_END = 53;
const PAY_CLICK = 57;
// Step 3: they stop and send, the report lands in the inbox.
const STEP_3 = 63;
const STOP_CLICK = 65;
const SEND_CLICK = 70;
const SENT = 71;
const INBOX_OPEN = 74;
const REPORT_START = 76;
const REPORT_STAGGER = 1.5;
const RESET = 96;

// The moment reduced motion freezes on: the report, filled in.
const FREEZE = 93;

// Length of a fade in or out, in percentages of the cycle.
const FADE = 2;

// The Recording runs 24 seconds between RECORDING_START and STOP_CLICK.
const RECORDING_SECONDS = 24;
const SECOND = (STOP_CLICK - RECORDING_START) / RECORDING_SECONDS;

function recordingAt(seconds: number) {
  return RECORDING_START + seconds * SECOND;
}

// What the Reviewer says, on the Recording's clock. The first sentence stands
// in as the title in the inbox, since no note is written.
const SENTENCES = [
  { seconds: 2, text: "The Pay button does nothing." },
  { seconds: 11, text: "I picked Pro, now I press Pay." },
  { seconds: 19, text: "I expected a confirmation." },
] as const;

const SPOKEN = SENTENCES.map(({ seconds, text }, i) => {
  const next = SENTENCES[i + 1];
  return {
    text,
    from: recordingAt(seconds),
    to: next ? recordingAt(next.seconds) - FADE : STOP_CLICK,
  };
});

// The checkout page is taller than the viewport and scrolls by
// SCROLL_DISTANCE, both as percentages of the viewport height.
const PAGE_HEIGHT = 140;
const SCROLL_DISTANCE = 30;
const SCROLL_SHIFT = (SCROLL_DISTANCE / PAGE_HEIGHT) * 100;

// The widget sits this far from the viewport's right and bottom edges, in
// percentages; its parts are sized in pixels, so the cursor targets them
// with calc().
const EDGE_RIGHT = 98;
const EDGE_BOTTOM = 96;
const TOOLBAR_SIZE = 24;
const TOOLBAR_OPEN_HEIGHT = 92;
const CARD_OFFSET = TOOLBAR_SIZE + 8;
const INTRO_CARD_WIDTH = 148;
const PROMPT = { left: 3, top: 4, width: 168, height: 70 };

function offset(percent: number, pixels = 0) {
  if (pixels === 0) return `${percent}%`;
  return `calc(${percent}% ${pixels < 0 ? "-" : "+"} ${Math.abs(pixels)}px)`;
}

type Point = {
  left: string;
  top: string;
};

const SITE_POINTS = {
  arrival: { left: "42%", top: "70%" },
  rest: { left: "70%", top: "48%" },
  toolbar: {
    left: offset(EDGE_RIGHT, -TOOLBAR_SIZE / 2),
    top: offset(EDGE_BOTTOM, -TOOLBAR_SIZE / 2),
  },
  // The microphone control is the topmost of the four, 6px padding included.
  mic: {
    left: offset(EDGE_RIGHT, -TOOLBAR_SIZE / 2),
    top: offset(EDGE_BOTTOM, -(TOOLBAR_OPEN_HEIGHT - 16)),
  },
  start: {
    left: offset(EDGE_RIGHT, -(CARD_OFFSET + INTRO_CARD_WIDTH / 2)),
    top: offset(EDGE_BOTTOM, -18),
  },
  allow: {
    left: offset(PROMPT.left, PROMPT.width - 28),
    top: offset(PROMPT.top, PROMPT.height - 18),
  },
  choose: { left: "46%", top: "75%" },
  scroll: { left: "62%", top: "46%" },
  pay: { left: "33%", top: `${85 - SCROLL_DISTANCE}%` },
  stop: {
    left: offset(EDGE_RIGHT, -TOOLBAR_SIZE / 2),
    top: offset(EDGE_BOTTOM, -33),
  },
  send: { left: offset(EDGE_RIGHT, -28), top: offset(EDGE_BOTTOM, -18) },
} satisfies Record<string, Point>;

type CursorStop = Point & {
  at: number;
  click: boolean;
};

const SITE_CURSOR_PATH: CursorStop[] = [
  { at: 0, ...SITE_POINTS.arrival, click: false },
  { at: SITE_OPEN, ...SITE_POINTS.arrival, click: false },
  { at: STEP_2 - 2, ...SITE_POINTS.rest, click: false },
  { at: TOOLBAR_CLICK, ...SITE_POINTS.toolbar, click: true },
  { at: MIC_CLICK - 2.5, ...SITE_POINTS.toolbar, click: false },
  { at: MIC_CLICK, ...SITE_POINTS.mic, click: true },
  { at: START_CLICK, ...SITE_POINTS.start, click: true },
  { at: ALLOW_CLICK, ...SITE_POINTS.allow, click: true },
  { at: CHOOSE_CLICK, ...SITE_POINTS.choose, click: true },
  { at: SCROLL_START, ...SITE_POINTS.scroll, click: false },
  { at: SCROLL_END, ...SITE_POINTS.scroll, click: false },
  { at: PAY_CLICK, ...SITE_POINTS.pay, click: true },
  { at: PAY_CLICK + 3, ...SITE_POINTS.pay, click: false },
  { at: STOP_CLICK, ...SITE_POINTS.stop, click: true },
  { at: SEND_CLICK, ...SITE_POINTS.send, click: true },
  { at: INBOX_OPEN + FADE, ...SITE_POINTS.send, click: false },
  // The jump back happens while the site is hidden.
  { at: INBOX_OPEN + FADE + 0.1, ...SITE_POINTS.arrival, click: false },
  { at: 100, ...SITE_POINTS.arrival, click: false },
];

const MAIL_POINTS = {
  rest: { left: "78%", top: "22%" },
  link: { left: "40%", top: "130px" },
} satisfies Record<string, Point>;

const MAIL_CURSOR_PATH: CursorStop[] = [
  { at: 0, ...MAIL_POINTS.rest, click: false },
  { at: 2, ...MAIL_POINTS.rest, click: false },
  { at: LINK_CLICK, ...MAIL_POINTS.link, click: true },
  { at: SITE_OPEN + FADE, ...MAIL_POINTS.link, click: false },
  { at: SITE_OPEN + FADE + 0.1, ...MAIL_POINTS.rest, click: false },
  { at: 100, ...MAIL_POINTS.rest, click: false },
];

const STEPS = [
  { label: "Review link", from: 0, to: STEP_2 },
  { label: "Record and talk", from: STEP_2, to: STEP_3 },
  { label: "Stop and send", from: STEP_3, to: RESET },
] as const;

const REPORT_ITEMS = 7;

function reportAt(index: number) {
  return REPORT_START + index * REPORT_STAGGER;
}

const ARIA_LABEL =
  "Animation in three steps. A review link in an email opens the client's site, where the widget appears. The Reviewer starts a narrated Recording, allows the microphone and talks while choosing a plan, moving to checkout and pressing a Pay button that does nothing; the Recording carries on across the page load. They stop and send, and the report lands in the inbox with the replay, the transcript, the console and network history, and a screenshot.";

const HIDDEN = "opacity: 0; transform: translateY(4px);";
const SHOWN = "opacity: 1; transform: none;";

// Shown from `from` to `to`, hidden the rest of the cycle.
function windowed(
  name: string,
  from: number,
  to: number,
  hidden = HIDDEN,
  shown = SHOWN,
) {
  return `@keyframes ${name} {
  0%, ${from}% { ${hidden} }
  ${from + FADE}%, ${to}% { ${shown} }
  ${Math.min(to + FADE, 100)}%, 100% { ${hidden} }
}
.${name} { opacity: 0; animation: ${name} ${CYCLE}s ease-out infinite; }`;
}

// Shown from `to` back round to `from`: the first scene and the first step.
function wrapped(name: string, from: number, to: number, hidden: string) {
  return `@keyframes ${name} {
  0%, ${to}% { ${SHOWN} }
  ${to + FADE}%, ${from}% { ${hidden} }
  ${from + FADE}%, 100% { ${SHOWN} }
}
.${name} { animation: ${name} ${CYCLE}s ease-out infinite; }`;
}

// A swap with no fade, for the timer digits.
function tick(name: string, from: number, to: number) {
  return `@keyframes ${name} {
  0% { opacity: 0; }
  ${from.toFixed(2)}% { opacity: 1; }
  ${to.toFixed(2)}%, 100% { opacity: 0; }
}
.${name} { opacity: 0; animation: ${name} ${CYCLE}s step-end infinite; }`;
}

function press(name: string, at: number) {
  return `@keyframes ${name} {
  0%, ${at - 0.5}% { transform: scale(1); }
  ${at}% { transform: scale(0.9); }
  ${at + 1.5}%, 100% { transform: scale(1); }
}
.${name} { animation: ${name} ${CYCLE}s ease-out infinite; }`;
}

function cursorKeyframes(name: string, path: CursorStop[]) {
  const stops = path
    .map(({ at, left, top }) => `${at}% { left: ${left}; top: ${top}; }`)
    .join("\n  ");
  return `@keyframes ${name} {\n  ${stops}\n}
.${name} { animation: ${name} ${CYCLE}s ease-in-out infinite; }`;
}

function rippleKeyframes(prefix: string, path: CursorStop[]) {
  return path
    .filter(({ click }) => click)
    .map(
      ({ at }, i) => `@keyframes ${prefix}-${i} {
  0%, ${at - 0.5}% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  ${at}% { opacity: 1; transform: translate(-50%, -50%) scale(0.3); }
  ${at + 5}%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.6); }
}
.${prefix}-${i} { opacity: 0; animation: ${prefix}-${i} ${CYCLE}s ease-out infinite; }`,
    )
    .join("\n");
}

function stepKeyframes() {
  return STEPS.map(({ from, to }, i) => {
    const active =
      i === 0
        ? wrapped(`nr-steps-step-${i}`, RESET, to, "opacity: 0.4;")
        : windowed(`nr-steps-step-${i}`, from, to, "opacity: 0.4;");
    return `${active}
@keyframes nr-steps-fill-${i} {
  0%, ${from}% { transform: scaleX(0); }
  ${to}%, ${RESET}% { transform: scaleX(1); }
  ${RESET + FADE}%, 100% { transform: scaleX(0); }
}
.nr-steps-fill-${i} { transform: scaleX(0); animation: nr-steps-fill-${i} ${CYCLE}s linear infinite; }`;
  }).join("\n");
}

function timerKeyframes() {
  return Array.from({ length: RECORDING_SECONDS + 1 }, (_, s) =>
    tick(
      `nr-steps-second-${s}`,
      recordingAt(s),
      s === RECORDING_SECONDS ? STOP_CLICK + 1 : recordingAt(s + 1),
    ),
  ).join("\n");
}

// The captions are centred with a transform, so their fade keeps it.
function captionKeyframes() {
  return SPOKEN.map(({ from, to }, i) =>
    windowed(
      `nr-steps-said-${i}`,
      from,
      to,
      "opacity: 0; transform: translate(-50%, 4px);",
      "opacity: 1; transform: translate(-50%, 0);",
    ),
  ).join("\n");
}

function reportKeyframes() {
  return Array.from({ length: REPORT_ITEMS }, (_, i) =>
    windowed(
      `nr-steps-report-${i}`,
      reportAt(i),
      RESET,
      "opacity: 0; transform: translateX(-4px);",
    ),
  ).join("\n");
}

const styles = `
${wrapped("nr-steps-scene-mail", RESET, SITE_OPEN, "opacity: 0;")}
${windowed("nr-steps-scene-site", SITE_OPEN, INBOX_OPEN, "opacity: 0;")}
${windowed("nr-steps-scene-inbox", INBOX_OPEN, RESET, "opacity: 0;")}
${stepKeyframes()}
${cursorKeyframes("nr-steps-mail-cursor", MAIL_CURSOR_PATH)}
${cursorKeyframes("nr-steps-site-cursor", SITE_CURSOR_PATH)}
${rippleKeyframes("nr-steps-mail-ripple", MAIL_CURSOR_PATH)}
${rippleKeyframes("nr-steps-site-ripple", SITE_CURSOR_PATH)}
${windowed("nr-steps-pricing", SITE_OPEN, CHOOSE_CLICK, "opacity: 0;")}
${windowed("nr-steps-checkout", CHECKOUT, INBOX_OPEN + FADE, "opacity: 0;")}
${windowed("nr-steps-toolbar", TOOLBAR_IN, ALLOW_CLICK, "opacity: 0; transform: scale(0.5);")}
${windowed("nr-steps-toolbar-controls", TOOLBAR_CLICK, ALLOW_CLICK, "opacity: 0;")}
${windowed("nr-steps-mic-pressed", MIC_CLICK, ALLOW_CLICK, "opacity: 0;")}
${windowed("nr-steps-intro-card", MIC_CLICK + 0.5, ALLOW_CLICK, "opacity: 0; transform: translateX(6px);")}
${windowed("nr-steps-prompt", START_CLICK + 0.5, ALLOW_CLICK, "opacity: 0; transform: translateY(-4px);")}
${windowed("nr-steps-pill", RECORDING_START - 1, CHOOSE_CLICK + 0.5, "opacity: 0; transform: scale(0.6);")}
${windowed("nr-steps-pill-again", CHECKOUT + 0.5, STOP_CLICK, "opacity: 0;")}
${windowed("nr-steps-resumed", CHECKOUT + 1, CHECKOUT + 7, "opacity: 0; transform: translateX(4px);")}
${windowed("nr-steps-ready-card", STOP_CLICK + 0.5, INBOX_OPEN + FADE, "opacity: 0; transform: translateX(6px);")}
${windowed("nr-steps-sent", SENT, INBOX_OPEN + FADE, "opacity: 0;")}
${captionKeyframes()}
${timerKeyframes()}
${reportKeyframes()}
${press("nr-steps-press-choose", CHOOSE_CLICK)}
${press("nr-steps-press-pay", PAY_CLICK)}
${press("nr-steps-press-send", SEND_CLICK)}

@keyframes nr-steps-toolbar-height {
  0%, ${TOOLBAR_CLICK}% { height: ${TOOLBAR_SIZE}px; }
  ${TOOLBAR_CLICK + 1.5}%, ${ALLOW_CLICK + FADE}% { height: ${TOOLBAR_OPEN_HEIGHT}px; }
  ${ALLOW_CLICK + FADE + 0.1}%, 100% { height: ${TOOLBAR_SIZE}px; }
}

@keyframes nr-steps-trigger {
  0%, ${TOOLBAR_CLICK}% { opacity: 1; }
  ${TOOLBAR_CLICK + 0.5}%, 100% { opacity: 0; }
}

@keyframes nr-steps-load {
  0%, ${CHOOSE_CLICK + 0.5}% { opacity: 0; }
  ${CHOOSE_CLICK + 1}%, ${CHECKOUT}% { opacity: 1; }
  ${CHECKOUT + 1}%, 100% { opacity: 0; }
}

@keyframes nr-steps-scroll {
  0%, ${SCROLL_START}% { transform: translateY(0); }
  ${SCROLL_END}%, ${INBOX_OPEN + FADE}% { transform: translateY(-${SCROLL_SHIFT}%); }
  ${INBOX_OPEN + FADE + 0.1}%, 100% { transform: translateY(0); }
}

@keyframes nr-steps-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

@keyframes nr-steps-wave {
  0%, 100% { transform: scaleY(0.35); }
  50% { transform: scaleY(1); }
}

.nr-steps-toolbar-height { height: ${TOOLBAR_SIZE}px; animation: nr-steps-toolbar-height ${CYCLE}s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
.nr-steps-trigger { animation: nr-steps-trigger ${CYCLE}s ease-out infinite; }
.nr-steps-load { opacity: 0; animation: nr-steps-load ${CYCLE}s ease-out infinite; }
.nr-steps-scroll { animation: nr-steps-scroll ${CYCLE}s ease-in-out infinite; }
.nr-steps-pulse { animation: nr-steps-pulse 1.4s ease-in-out infinite; }
.nr-steps-wave { transform: scaleY(0.35); animation: nr-steps-wave 0.9s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  .nr-steps-root, .nr-steps-root * {
    animation-play-state: paused !important;
    animation-delay: -${(FREEZE / 100) * CYCLE}s !important;
  }
}
`;

export function NarratedStepsAnimation() {
  return (
    <div
      role="img"
      aria-label={ARIA_LABEL}
      className="nr-steps-root @container flex aspect-[5/4] w-full flex-col gap-3 sm:aspect-[4/3]"
    >
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <StepIndicator />
      <div className="grid min-h-0 flex-1">
        <Scene className="nr-steps-scene-mail">
          <TerminalFrame
            title="Mail"
            contentClassName="relative min-h-0 flex-1 overflow-hidden"
          >
            <MailView />
          </TerminalFrame>
        </Scene>
        <Scene className="nr-steps-scene-site">
          <TerminalFrame
            title="yourclient.com"
            contentClassName="relative min-h-0 flex-1 overflow-hidden bg-zinc-950"
          >
            <SiteView />
          </TerminalFrame>
        </Scene>
        <Scene className="nr-steps-scene-inbox">
          <TerminalFrame
            title="Faster Fixes · Inbox"
            contentClassName="flex min-h-0 flex-1 flex-col gap-2 p-2.5 font-mono text-[9px] leading-[14px] @md:gap-2.5 @md:p-3 @md:text-[10px] @md:leading-4"
          >
            <InboxView />
          </TerminalFrame>
        </Scene>
      </div>
    </div>
  );
}

function StepIndicator() {
  return (
    <ol className="grid grid-cols-3 gap-3">
      {STEPS.map(({ label }, i) => (
        <li key={label} className="flex min-w-0 flex-col gap-1.5">
          <span
            className={`nr-steps-step-${i} flex min-w-0 items-center gap-1.5 text-[11px] text-foreground @md:text-xs`}
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-foreground/50 font-mono text-[10px]">
              {i + 1}
            </span>
            <span className="truncate">{label}</span>
          </span>
          <span className="relative h-px overflow-hidden bg-border">
            <span
              className={`nr-steps-fill-${i} absolute inset-0 origin-left bg-foreground`}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

type SceneProps = {
  className: string;
  children: ReactNode;
};

function Scene({ className, children }: SceneProps) {
  return (
    <div className={`${className} grid min-h-0 [grid-area:1/1]`}>
      {children}
    </div>
  );
}

function MailView() {
  return (
    <>
      <div className="absolute inset-x-[6%] top-3 flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/35 font-mono text-[9px] text-[color:oklch(from_var(--color-primary)_0.78_c_h)]">
            SN
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[11px] leading-4 text-zinc-200">
              Studio North
            </span>
            <span className="truncate font-mono text-[9px] leading-3 text-zinc-500">
              to Sarah
            </span>
          </div>
          <span className="ml-auto font-mono text-[9px] text-zinc-600">
            9:41
          </span>
        </div>
        <span className="truncate text-xs font-medium text-zinc-100">
          Review of the new checkout
        </span>
        <div className="flex flex-col gap-1.5">
          <span className="h-1.5 w-full rounded-[2px] bg-zinc-800" />
          <span className="h-1.5 w-[80%] rounded-[2px] bg-zinc-800" />
        </div>
      </div>

      <div className="absolute inset-x-[6%] top-[118px] flex h-6 items-center gap-1.5 rounded-[4px] border border-zinc-700 bg-zinc-950 px-2">
        <Link2Icon className="size-3 shrink-0 text-[color:oklch(from_var(--color-primary)_0.78_c_h)]" />
        <span className="truncate font-mono text-[10px] text-[color:oklch(from_var(--color-primary)_0.78_c_h)] underline decoration-[color:oklch(from_var(--color-primary)_0.78_c_h)]/40 underline-offset-2">
          yourclient.com/pricing?ff_token=8f2kq
        </span>
      </div>

      <div className="absolute inset-x-[6%] top-[154px] flex flex-col gap-1.5">
        <span className="h-1.5 w-[55%] rounded-[2px] bg-zinc-800" />
        <span className="h-1.5 w-[25%] rounded-[2px] bg-zinc-800" />
        <span className="mt-3 h-1.5 w-full rounded-[2px] bg-zinc-800" />
        <span className="h-1.5 w-[90%] rounded-[2px] bg-zinc-800" />
        <span className="h-1.5 w-[40%] rounded-[2px] bg-zinc-800" />
        <span className="mt-3 h-1.5 w-[20%] rounded-[2px] bg-zinc-800" />
      </div>

      <Ripples prefix="nr-steps-mail-ripple" path={MAIL_CURSOR_PATH} />
      <MousePointer2Icon className="nr-steps-mail-cursor absolute size-4 -translate-x-[3px] -translate-y-[3px] fill-zinc-100 text-zinc-900" />
    </>
  );
}

function SiteView() {
  return (
    <>
      <PricingPage />
      <div className="nr-steps-checkout absolute inset-0">
        <div
          className="nr-steps-scroll absolute inset-x-0 top-0"
          style={{ height: `${PAGE_HEIGHT}%` }}
        >
          <CheckoutPage />
        </div>
      </div>

      {/* A full page load: the widget reloads with the page */}
      <div className="nr-steps-load absolute inset-0 bg-zinc-950" />

      <Toolbar />
      <IntroCard />
      <MicrophonePrompt />
      <RecordingPill className="nr-steps-pill" />
      <RecordingPill className="nr-steps-pill-again" />
      <div
        className="nr-steps-resumed absolute rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[9px] leading-3 whitespace-nowrap text-zinc-200 shadow-lg"
        style={{
          right: offset(100 - EDGE_RIGHT, CARD_OFFSET),
          bottom: offset(100 - EDGE_BOTTOM, 44),
        }}
      >
        Recording resumed.
      </div>
      <ReadyCard />
      <Captions />

      <Ripples prefix="nr-steps-site-ripple" path={SITE_CURSOR_PATH} />
      <MousePointer2Icon className="nr-steps-site-cursor absolute size-4 -translate-x-[3px] -translate-y-[3px] fill-zinc-100 text-zinc-900" />
    </>
  );
}

type RipplesProps = {
  prefix: string;
  path: CursorStop[];
};

function Ripples({ prefix, path }: RipplesProps) {
  return path
    .filter(({ click }) => click)
    .map(({ at, left, top }, i) => (
      <span
        key={at}
        className={`${prefix}-${i} absolute size-6 rounded-full border-2 border-[color:oklch(from_var(--color-primary)_0.78_c_h)]/80`}
        style={{ left, top }}
      />
    ));
}

function SiteNavigation() {
  return (
    <div className="absolute inset-x-0 top-0 flex h-[11%] items-center gap-[4%] border-b border-zinc-800 px-[6%]">
      <span className="h-[30%] w-[12%] rounded-[2px] bg-zinc-700" />
      <span className="ml-auto h-[22%] w-[9%] rounded-[2px] bg-zinc-800" />
      <span className="h-[22%] w-[9%] rounded-[2px] bg-zinc-800" />
    </div>
  );
}

const PLAN_CARDS = [
  { left: 6, chosen: false },
  { left: 34, chosen: true },
  { left: 62, chosen: false },
] as const;

function PricingPage() {
  return (
    <div className="nr-steps-pricing absolute inset-0">
      <SiteNavigation />
      <span className="absolute top-[18%] left-[30%] h-[5%] w-[40%] rounded-[2px] bg-zinc-700" />
      {PLAN_CARDS.map(({ left, chosen }) => (
        <div
          key={left}
          className={`absolute top-[34%] flex h-[48%] w-[24%] flex-col gap-1 rounded-md border bg-zinc-900 p-1.5 ${chosen ? "border-zinc-600" : "border-zinc-800"}`}
          style={{ left: `${left}%` }}
        >
          <span className="h-1 w-[45%] rounded-[1px] bg-zinc-700" />
          <span className="h-2 w-[60%] rounded-[2px] bg-zinc-600" />
          <span className="h-1 w-full rounded-[1px] bg-zinc-800" />
          <span className="h-1 w-[80%] rounded-[1px] bg-zinc-800" />
          <span
            className={`mt-auto h-[16%] w-full rounded-[3px] ${chosen ? "nr-steps-press-choose bg-zinc-300" : "bg-zinc-700"}`}
          />
        </div>
      ))}
    </div>
  );
}

// Converts viewport percentages to percentages of the taller page.
function onPage(viewportPercent: number) {
  return `${(viewportPercent / PAGE_HEIGHT) * 100}%`;
}

function CheckoutPage() {
  return (
    <div className="absolute inset-0">
      <div className="absolute inset-x-0 top-0" style={{ height: onPage(100) }}>
        <SiteNavigation />
      </div>
      <span
        className="absolute left-[8%] w-[30%] rounded-[2px] bg-zinc-700"
        style={{ top: onPage(18), height: onPage(5) }}
      />

      {[30, 46, 62].map((top) => (
        <div
          key={top}
          className="absolute left-[8%] flex w-[50%] flex-col gap-[6%]"
          style={{ top: onPage(top), height: onPage(13) }}
        >
          <span className="h-[18%] w-[30%] rounded-[1px] bg-zinc-800" />
          <span className="flex-1 rounded-[3px] border border-zinc-800 bg-zinc-900" />
        </div>
      ))}

      {/* Order summary */}
      <div
        className="absolute left-[64%] flex w-[28%] flex-col gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 p-1.5"
        style={{ top: onPage(30), height: onPage(36) }}
      >
        <span className="h-1 w-[50%] rounded-[1px] bg-zinc-700" />
        <span className="h-2 w-[40%] rounded-[2px] bg-zinc-600" />
        <span className="mt-auto h-px w-full bg-zinc-800" />
        <span className="h-1 w-[70%] rounded-[1px] bg-zinc-800" />
      </div>

      <span
        className="nr-steps-press-pay absolute left-[8%] flex w-[50%] items-center justify-center rounded-[4px] bg-zinc-200 text-[10px] font-semibold text-zinc-900"
        style={{ top: onPage(80), height: onPage(10) }}
      >
        Pay $49
      </span>

      <span
        className="absolute inset-x-0 h-px bg-zinc-900"
        style={{ top: onPage(120) }}
      />
    </div>
  );
}

function widgetAnchor(rightPixels: number) {
  return {
    right: offset(100 - EDGE_RIGHT, rightPixels),
    bottom: offset(100 - EDGE_BOTTOM),
  };
}

const TOOLBAR_CONTROLS = [
  { key: "mic", Icon: MicIcon },
  { key: "list", Icon: ListIcon },
  { key: "pins", Icon: EyeIcon },
  { key: "exit", Icon: XIcon },
] as const;

// Collapsed on load, it grows upward to its four controls when clicked.
function Toolbar() {
  return (
    <div
      className="nr-steps-toolbar absolute"
      style={{ ...widgetAnchor(0), width: TOOLBAR_SIZE }}
    >
      <div className="nr-steps-toolbar-height relative overflow-hidden rounded-full bg-primary shadow-lg">
        <span className="nr-steps-trigger absolute inset-x-0 bottom-0 flex size-6 items-center justify-center">
          <MessageSquareIcon className="size-3 text-white" />
        </span>
        <span className="nr-steps-toolbar-controls absolute inset-x-0 bottom-0 flex flex-col items-center py-1.5">
          {TOOLBAR_CONTROLS.map(({ key, Icon }) => (
            <span
              key={key}
              className="relative flex h-5 w-5 items-center justify-center"
            >
              {key === "mic" ? (
                <span className="nr-steps-mic-pressed absolute inset-0.5 rounded-full bg-white/25" />
              ) : null}
              <Icon className="relative size-3 text-white" />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

function IntroCard() {
  return (
    <div
      className="nr-steps-intro-card absolute flex flex-col gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 p-2 shadow-lg"
      style={{ ...widgetAnchor(CARD_OFFSET), width: INTRO_CARD_WIDTH }}
    >
      <span className="text-[10px] leading-[14px] font-medium text-zinc-100">
        Record with your voice
      </span>
      <span className="h-1 w-full rounded-[1px] bg-zinc-700" />
      <span className="h-1 w-[70%] rounded-[1px] bg-zinc-700" />
      <span className="mt-0.5 flex h-5 items-center justify-center rounded-[4px] bg-primary text-[9px] font-medium text-primary-foreground">
        Start recording
      </span>
    </div>
  );
}

// The browser's own permission prompt, not the widget's.
function MicrophonePrompt() {
  return (
    <div
      className="nr-steps-prompt absolute flex flex-col rounded-md border border-zinc-600 bg-zinc-800 p-2 shadow-xl"
      style={{
        left: `${PROMPT.left}%`,
        top: `${PROMPT.top}%`,
        width: PROMPT.width,
        height: PROMPT.height,
      }}
    >
      <span className="h-3.5 truncate text-[9px] leading-[14px] text-zinc-400">
        yourclient.com wants to
      </span>
      <span className="flex h-3.5 items-center gap-1 text-[10px] leading-[14px] text-zinc-100">
        <MicIcon className="size-3 shrink-0" />
        Use your microphone
      </span>
      <span className="mt-auto flex h-5 justify-end gap-1.5 text-[9px] font-medium">
        <span className="flex w-10 items-center justify-center rounded-[4px] border border-zinc-600 text-zinc-300">
          Block
        </span>
        <span className="flex w-10 items-center justify-center rounded-[4px] bg-primary text-primary-foreground">
          Allow
        </span>
      </span>
    </div>
  );
}

type RecordingPillProps = {
  className: string;
};

// Stands in the toolbar's place while the narrated Recording runs.
function RecordingPill({ className }: RecordingPillProps) {
  return (
    <div
      className={`${className} absolute flex flex-col items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 pt-1.5 pb-0.5 shadow-lg`}
      style={{ ...widgetAnchor(0), width: TOOLBAR_SIZE }}
    >
      <span className="nr-steps-pulse size-1.5 rounded-full bg-red-500" />
      <span className="relative h-2.5 w-full font-mono text-[7px] leading-[10px] text-zinc-200">
        {Array.from({ length: RECORDING_SECONDS + 1 }, (_, s) => (
          <span
            key={s}
            className={`nr-steps-second-${s} absolute inset-0 text-center`}
          >
            0:{String(s).padStart(2, "0")}
          </span>
        ))}
      </span>
      <span className="flex size-[18px] items-center justify-center rounded-full bg-zinc-800">
        <SquareIcon className="size-2 fill-zinc-200 text-zinc-200" />
      </span>
      <span className="flex size-[18px] items-center justify-center">
        <XIcon className="size-2.5 text-zinc-400" />
      </span>
    </div>
  );
}

function ReadyCard() {
  return (
    <div
      className="nr-steps-ready-card absolute flex w-[156px] flex-col gap-1.5 overflow-hidden rounded-md border border-zinc-700 bg-zinc-900 p-2 shadow-lg"
      style={widgetAnchor(0)}
    >
      <span className="flex items-center text-[10px] leading-[14px] font-medium text-zinc-100">
        Recording ready
        <span className="ml-auto font-mono text-[9px] font-normal text-zinc-500">
          0:{RECORDING_SECONDS}
        </span>
      </span>
      <span className="flex h-5 items-center rounded-[4px] border border-zinc-700 bg-zinc-950 px-1.5 text-[9px] text-zinc-500">
        Add a note (optional)
      </span>
      <span className="mt-0.5 flex h-5 justify-end gap-1.5 text-[9px] font-medium">
        <span className="flex w-12 items-center justify-center rounded-[4px] text-zinc-400">
          Discard
        </span>
        <span className="nr-steps-press-send flex w-10 items-center justify-center rounded-[4px] bg-primary text-primary-foreground">
          Send
        </span>
      </span>
      <span className="nr-steps-sent absolute inset-0 flex items-center justify-center gap-1.5 bg-zinc-900 text-[10px] text-zinc-100">
        <CheckIcon className="size-3 text-emerald-400" />
        Recording sent.
      </span>
    </div>
  );
}

const WAVE_BARS = [0, 0.2, 0.45, 0.1, 0.3];

// What the Reviewer says, drawn as speech: the widget itself shows no captions.
function Captions() {
  return SPOKEN.map(({ text }, i) => (
    <div
      key={text}
      className={`nr-steps-said-${i} absolute top-[14%] left-1/2 flex max-w-[92%] items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900/95 py-1 pr-2.5 pl-2 shadow-lg`}
    >
      <span className="flex h-3 shrink-0 items-center gap-[2px]">
        {WAVE_BARS.map((delay) => (
          <span
            key={delay}
            className="nr-steps-wave h-full w-[2px] rounded-full bg-red-400"
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
      </span>
      <span className="truncate text-[10px] leading-4 text-zinc-100 italic @md:text-[11px]">
        “{text}”
      </span>
    </div>
  ));
}

function InboxView() {
  return (
    <>
      <div className="nr-steps-report-0 flex flex-col gap-0.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 @md:py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-1.5 shrink-0 rounded-full bg-[color:oklch(from_var(--color-primary)_0.78_c_h)]" />
          <span className="truncate font-sans text-[11px] text-zinc-100 @md:text-xs">
            {SENTENCES[0].text}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1 rounded border border-zinc-700 px-1.5 text-zinc-400">
            <MicIcon className="size-2.5" />
            0:{RECORDING_SECONDS}
          </span>
        </div>
        <span className="hidden truncate pl-3.5 text-zinc-500 @md:block">
          Sarah · /pricing · just now
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-2.5 @md:gap-3">
        <ReplayThumbnail />
        <div className="flex min-w-0 flex-col gap-1 @md:gap-1.5">
          <span className="nr-steps-report-2 text-zinc-600">transcript</span>
          {SENTENCES.map(({ seconds, text }, i) => (
            <span
              key={seconds}
              className={`nr-steps-report-${i + 2} flex min-w-0 gap-1.5`}
            >
              <span className="shrink-0 text-zinc-600">
                0:{String(seconds).padStart(2, "0")}
              </span>
              <span className="truncate font-sans text-zinc-300">{text}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 border-t border-zinc-800 pt-2 @md:pt-2.5">
        <span className="nr-steps-report-5 flex min-w-0 flex-col">
          <span className="text-zinc-600">console</span>
          <span className="truncate text-red-400">1 error</span>
        </span>
        <span className="nr-steps-report-5 flex min-w-0 flex-col">
          <span className="text-zinc-600">network</span>
          <span className="truncate text-zinc-300">
            POST <span className="hidden @md:inline">/api/checkout </span>
            <span className="text-red-400">500</span>
          </span>
        </span>
        <span className="nr-steps-report-6 flex min-w-0 flex-col">
          <span className="text-zinc-600">screenshot</span>
          <span className="truncate text-zinc-300">1440 × 900</span>
        </span>
      </div>
    </>
  );
}

// A poster of the replay: the checkout page as the Recording last showed it.
function ReplayThumbnail() {
  return (
    <div className="nr-steps-report-1 flex min-h-0 min-w-0 flex-col gap-1 @md:gap-1.5">
      <span className="text-zinc-600">replay</span>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-md border border-zinc-800 bg-zinc-950">
        <span className="absolute inset-x-0 top-0 h-[10%] border-b border-zinc-800" />
        <span className="absolute top-[18%] left-[8%] h-[5%] w-[30%] rounded-[1px] bg-zinc-800" />
        {[30, 44].map((top) => (
          <span
            key={top}
            className="absolute left-[8%] h-[9%] w-[50%] rounded-[2px] border border-zinc-800"
            style={{ top: `${top}%` }}
          />
        ))}
        <span className="absolute top-[60%] left-[8%] h-[9%] w-[50%] rounded-[2px] bg-zinc-700" />
        <span className="absolute top-[30%] left-[64%] h-[30%] w-[28%] rounded-[2px] border border-zinc-800" />
        <span className="absolute inset-0 bg-zinc-950/40" />
        <span className="absolute top-[45%] left-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-100/90">
          <PlayIcon className="ml-px size-3 fill-zinc-900 text-zinc-900" />
        </span>
        <span className="absolute inset-x-[8%] bottom-[9%] h-0.5 rounded-full bg-zinc-800">
          {SENTENCES.map(({ seconds }) => (
            <span
              key={seconds}
              className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-zinc-500"
              style={{ left: `${(seconds / RECORDING_SECONDS) * 100}%` }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
