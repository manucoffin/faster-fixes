import { TerminalFrame } from "@/app/(public)/(home)/_features/how-it-works/flow-animations";
import {
  CheckIcon,
  EyeIcon,
  ListIcon,
  MessageSquareIcon,
  MicIcon,
  MousePointer2Icon,
  PlayIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

const CYCLE = 16;

// Percentages of the cycle. The narrated Recording runs from START_CLICK to
// STOP_CLICK; the report then replays it between REPLAY_START and REPLAY_END.
const WIDGET_CLICK = 6;
const MIC_CLICK = 12;
const START_CLICK = 18;
const NAV_CLICK = 30;
const PLAN_CLICK = 39;
const SAVE_CLICK = 47;
const SAVE_AGAIN = 52;
const STOP_CLICK = 60;
const SEND_CLICK = 66;
const INBOX_IN = 70;
const REPLAY_START = 74;
const REPLAY_END = 92;
const RESET = 95;

// Length of a fade in or out, in percentages of the cycle.
const FADE = 1;

const DURATION_SECONDS = 14;

// What the Reviewer says, from `at` to `until` on the cycle. The first
// sentence stands in as the report's title, since no note was written.
const SENTENCES = [
  { at: 21, until: 27, text: "The save button on billing does nothing." },
  { at: 29, until: 38, text: "I open Billing and pick the annual plan." },
  { at: 47, until: 55, text: "I press save, and nothing happens." },
] as const;

const ARIA_LABEL =
  "Animation showing a Reviewer on a client's site opening the Faster Fixes widget and starting a narrated Recording. While a voice waveform runs beside the recording pill, they go from the Profile page to the Billing page, pick the annual plan and click Save twice with no effect, then stop and send the Recording. The report lands in the inbox, titled with their first sentence, The save button on billing does nothing, with a replay of both pages and a transcript of three timed sentences that light up as the replay plays.";

function secondsAt(at: number) {
  return ((at - START_CLICK) / (STOP_CLICK - START_CLICK)) * DURATION_SECONDS;
}

function formatSeconds(seconds: number) {
  return `0:${String(Math.round(seconds)).padStart(2, "0")}`;
}

// Where a moment of the live Recording falls in the replay of the report.
function toReplay(at: number) {
  return (
    REPLAY_START +
    ((at - START_CLICK) / (STOP_CLICK - START_CLICK)) *
      (REPLAY_END - REPLAY_START)
  );
}

// The widget is drawn in pixels from the bottom right corner of the page, so
// it keeps its size at every width; the page itself is drawn in percentages.
const INSET = 8;
const BUTTON = 26;
const CONTROL = 20;
const TOOLBAR_PAD = 3;
const TOOLBAR_HEIGHT = 4 * CONTROL + 2 * TOOLBAR_PAD;
const PILL_ROW = 20;
const CARD_WIDTH = 140;
const CARD_GAP = 6;
const CARD_PAD = 7;
const CARD_BUTTON = 18;
const CARD_RIGHT = INSET + BUTTON + CARD_GAP;

// A distance from the right or bottom edge of the page.
function fromFarEdge(px: number) {
  return `calc(100% - ${px}px)`;
}

type Point = { x: string; y: string };

type CursorStop = {
  at: number;
  point: Point;
  click?: true;
  onPage?: true;
};

const REST_POINT = { x: "62%", y: "34%" };
const WIDGET_POINT = {
  x: fromFarEdge(INSET + BUTTON / 2),
  y: fromFarEdge(INSET + BUTTON / 2),
};
// The microphone is the top control of the expanded toolbar.
const MIC_POINT = {
  x: WIDGET_POINT.x,
  y: fromFarEdge(INSET + TOOLBAR_PAD + 3.5 * CONTROL),
};
const CARD_BUTTON_POINT = {
  x: fromFarEdge(CARD_RIGHT + CARD_WIDTH / 2),
  y: fromFarEdge(INSET + CARD_PAD + CARD_BUTTON / 2),
};
const STOP_POINT = {
  x: WIDGET_POINT.x,
  y: fromFarEdge(INSET + TOOLBAR_PAD + PILL_ROW * 1.5),
};

// Page elements, as percentages of the page viewport.
const NAV_ITEMS = ["Profile", "Billing", "Team"] as const;
const NAV = { left: 4, top: 20, width: 17, height: 8, step: 10 };
const PLANS = [
  { key: "monthly", name: "Monthly", price: "$12 / mo", left: 26 },
  { key: "annual", name: "Annual", price: "$120 / yr", left: 53 },
] as const;
const PLAN = { top: 32, width: 24, height: 26 };
const SAVE = { left: 26, top: 64, width: 14, height: 10 };

const BILLING_POINT = {
  x: `${NAV.left + NAV.width / 2}%`,
  y: `${NAV.top + NAV.step + NAV.height / 2}%`,
};
const ANNUAL_POINT = {
  x: `${PLANS[1].left + PLAN.width / 2}%`,
  y: `${PLAN.top + PLAN.height / 2}%`,
};
const SAVE_POINT = {
  x: `${SAVE.left + SAVE.width / 2}%`,
  y: `${SAVE.top + SAVE.height / 2}%`,
};
const DRIFT_POINT = { x: "44%", y: "58%" };

// Cursor stops. A stop with `click` shows a ripple on arrival; a stop with
// `onPage` is replayed in the report, which never shows the widget.
const CURSOR_PATH: CursorStop[] = [
  { at: 0, point: REST_POINT },
  { at: 2, point: REST_POINT },
  { at: WIDGET_CLICK, point: WIDGET_POINT, click: true },
  { at: MIC_CLICK - 2.5, point: WIDGET_POINT },
  { at: MIC_CLICK, point: MIC_POINT, click: true },
  { at: START_CLICK, point: CARD_BUTTON_POINT, click: true },
  { at: 24, point: DRIFT_POINT, onPage: true },
  { at: NAV_CLICK, point: BILLING_POINT, click: true, onPage: true },
  { at: 33, point: BILLING_POINT, onPage: true },
  { at: PLAN_CLICK, point: ANNUAL_POINT, click: true, onPage: true },
  { at: 42, point: ANNUAL_POINT, onPage: true },
  { at: SAVE_CLICK, point: SAVE_POINT, click: true, onPage: true },
  { at: SAVE_AGAIN, point: SAVE_POINT, click: true, onPage: true },
  { at: 55, point: SAVE_POINT, onPage: true },
  { at: STOP_CLICK, point: STOP_POINT, click: true },
  { at: SEND_CLICK, point: CARD_BUTTON_POINT, click: true },
  { at: RESET, point: CARD_BUTTON_POINT },
  { at: 100, point: REST_POINT },
];

const CLICKS = CURSOR_PATH.filter(({ click }) => click);
const REPLAY_PATH = CURSOR_PATH.filter(({ onPage }) => onPage);

const WAVE_BARS = [
  0.5, 0.8, 0.6, 1, 0.7, 0.45, 0.9, 0.65, 1, 0.55, 0.8, 0.4, 0.75, 0.95, 0.6,
  0.5, 0.85, 0.45,
];

const SHOWN = "opacity: 1; transform: none;";

// Classes visible on the final frame, and the ones hidden on it, so the
// reduced-motion block can freeze the end of the story.
const finalShown: string[] = [];
const finalHidden: string[] = [];

// Visible from `from` to `to`, hidden the rest of the cycle.
function show(name: string, from: number, to = RESET, hidden = "opacity: 0;") {
  (to === RESET ? finalShown : finalHidden).push(name);
  return `@keyframes ${name} {
  0%, ${from}% { ${hidden} }
  ${from + FADE}%, ${to}% { ${SHOWN} }
  ${to + FADE}%, 100% { ${hidden} }
}
.${name} { opacity: 0; animation: ${name} ${CYCLE}s ease-out infinite; }`;
}

// Hidden from `from` to `to`, visible the rest of the cycle.
function hide(name: string, from: number, to = RESET) {
  (to === RESET ? finalHidden : finalShown).push(name);
  return `@keyframes ${name} {
  0%, ${from}% { opacity: 1; }
  ${from + FADE}%, ${to}% { opacity: 0; }
  ${to + FADE}%, 100% { opacity: 1; }
}
.${name} { animation: ${name} ${CYCLE}s ease-out infinite; }`;
}

type Scene = "live" | "replay";

// The page changes the same way live and in its replay, on a different clock.
function sceneKeyframes(scene: Scene) {
  const at = scene === "live" ? (value: number) => value : toReplay;
  return [
    hide(`nr-hero-${scene}-profile`, at(NAV_CLICK)),
    show(`nr-hero-${scene}-billing`, at(NAV_CLICK)),
    hide(`nr-hero-${scene}-monthly`, at(PLAN_CLICK)),
    show(`nr-hero-${scene}-annual`, at(PLAN_CLICK)),
  ].join("\n");
}

function cursorKeyframes() {
  const stops = CURSOR_PATH.map(
    ({ at, point }) => `${at}% { left: ${point.x}; top: ${point.y}; }`,
  ).join("\n  ");
  return `@keyframes nr-hero-cursor {\n  ${stops}\n}
.nr-hero-cursor { animation: nr-hero-cursor ${CYCLE}s ease-in-out infinite; }
${hide("nr-hero-cursor-fade", INBOX_IN - 2)}`;
}

function replayCursorKeyframes() {
  const stops = REPLAY_PATH.map(
    ({ at, point }) =>
      `${toReplay(at).toFixed(2)}% { left: ${point.x}; top: ${point.y}; }`,
  ).join("\n  ");
  const first = REPLAY_PATH[0]?.point ?? REST_POINT;
  return `@keyframes nr-hero-replay-cursor {
  0%, ${REPLAY_START}% { left: ${first.x}; top: ${first.y}; }
  ${stops}
  100% { left: ${SAVE_POINT.x}; top: ${SAVE_POINT.y}; }
}
.nr-hero-replay-cursor { left: ${SAVE_POINT.x}; top: ${SAVE_POINT.y}; animation: nr-hero-replay-cursor ${CYCLE}s ease-in-out infinite; }`;
}

function rippleKeyframes() {
  return CLICKS.map(
    ({ at }, i) => `@keyframes nr-hero-ripple-${i} {
  0%, ${at - 0.5}% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  ${at}% { opacity: 1; transform: translate(-50%, -50%) scale(0.3); }
  ${at + 4}%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.5); }
}
.nr-hero-ripple-${i} { opacity: 0; animation: nr-hero-ripple-${i} ${CYCLE}s ease-out infinite; }`,
  ).join("\n");
}

// One span per second on the pill, each shown for its second only.
function elapsedKeyframes() {
  const step = (STOP_CLICK - START_CLICK) / DURATION_SECONDS;
  return Array.from({ length: DURATION_SECONDS }, (_, i) => {
    const from = (START_CLICK + i * step).toFixed(2);
    const to = (START_CLICK + (i + 1) * step).toFixed(2);
    return `@keyframes nr-hero-elapsed-${i} { 0% { opacity: 0; } ${from}% { opacity: 1; } ${to}%, 100% { opacity: 0; } }
.nr-hero-elapsed-${i} { opacity: 0; animation: nr-hero-elapsed-${i} ${CYCLE}s step-end infinite; }`;
  }).join("\n");
}

// The waveform stays low between sentences and swells while one is said.
function voiceKeyframes() {
  const stops = SENTENCES.map(
    ({ at, until }) =>
      `${at}% { transform: scaleY(0.25); } ${at + 1.5}%, ${until - 1.5}% { transform: scaleY(1); } ${until}% { transform: scaleY(0.25); }`,
  ).join("\n  ");
  return `@keyframes nr-hero-voice {
  0% { transform: scaleY(0.25); }
  ${stops}
  100% { transform: scaleY(0.25); }
}
.nr-hero-voice { transform: scaleY(0.25); animation: nr-hero-voice ${CYCLE}s ease-in-out infinite; }`;
}

function transcriptKeyframes() {
  return SENTENCES.map(({ at }, i) =>
    show(`nr-hero-line-${i}`, toReplay(at), RESET, "opacity: 0.35;"),
  ).join("\n");
}

const styles = `
${sceneKeyframes("live")}
${sceneKeyframes("replay")}
${cursorKeyframes()}
${replayCursorKeyframes()}
${rippleKeyframes()}
${elapsedKeyframes()}
${voiceKeyframes()}
${transcriptKeyframes()}
${show("nr-hero-request", toReplay(SAVE_CLICK), RESET, "opacity: 0.35;")}
${hide("nr-hero-button", WIDGET_CLICK, STOP_CLICK)}
${show("nr-hero-toolbar", WIDGET_CLICK, START_CLICK, "opacity: 0; transform: scaleY(0.3);")}
${show("nr-hero-intro", MIC_CLICK, START_CLICK, "opacity: 0; transform: translateY(4px);")}
${show("nr-hero-pill", START_CLICK, STOP_CLICK, "opacity: 0; transform: scale(0.9);")}
${show("nr-hero-wave", START_CLICK + 1, STOP_CLICK, "opacity: 0; transform: translateX(4px);")}
${show("nr-hero-ready", STOP_CLICK, SEND_CLICK, "opacity: 0; transform: translateY(4px);")}
${show("nr-hero-sent", SEND_CLICK)}
${show("nr-hero-inbox", INBOX_IN, RESET, "opacity: 0; transform: translateY(6%);")}

@keyframes nr-hero-page {
  0%, ${INBOX_IN}% { opacity: 1; transform: none; }
  ${INBOX_IN + 2}%, ${RESET}% { opacity: 0.45; transform: scale(0.97); }
  ${RESET + 2}%, 100% { opacity: 1; transform: none; }
}

@keyframes nr-hero-press {
  0%, ${SAVE_CLICK - 0.5}% { transform: scale(1); }
  ${SAVE_CLICK}% { transform: scale(0.9); }
  ${SAVE_CLICK + 1.5}%, ${SAVE_AGAIN - 0.5}% { transform: scale(1); }
  ${SAVE_AGAIN}% { transform: scale(0.9); }
  ${SAVE_AGAIN + 1.5}%, 100% { transform: scale(1); }
}

@keyframes nr-hero-playhead {
  0%, ${REPLAY_START}% { left: 0%; }
  ${REPLAY_END}%, 100% { left: 100%; }
}

@keyframes nr-hero-bar {
  0% { transform: scaleY(0.3); }
  100% { transform: scaleY(1); }
}

@keyframes nr-hero-pulse {
  50% { opacity: 0.35; }
}

.nr-hero-page { transform-origin: top center; animation: nr-hero-page ${CYCLE}s ease-out infinite; }
.nr-hero-press { animation: nr-hero-press ${CYCLE}s ease-out infinite; }
.nr-hero-playhead { left: 0%; animation: nr-hero-playhead ${CYCLE}s linear infinite; }
.nr-hero-toolbar { transform-origin: bottom center; }
.nr-hero-bar { animation: nr-hero-bar 0.45s ease-in-out infinite alternate; }
.nr-hero-pulse { animation: nr-hero-pulse 1.4s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  ${finalShown.map((name) => `.${name}`).join(", ")} { animation: none; opacity: 1; transform: none; }
  ${finalHidden.map((name) => `.${name}`).join(", ")}, ${CLICKS.map((_, i) => `.nr-hero-ripple-${i}`).join(", ")} { animation: none; opacity: 0; }
  .nr-hero-page { animation: none; opacity: 0.45; transform: scale(0.97); }
  .nr-hero-replay-cursor, .nr-hero-press, .nr-hero-bar, .nr-hero-pulse, .nr-hero-voice { animation: none; }
  .nr-hero-playhead { animation: none; left: 100%; }
}
`;

export function NarratedHeroAnimation() {
  return (
    <div
      role="img"
      aria-label={ARIA_LABEL}
      className="@container relative aspect-square w-full sm:aspect-[4/3]"
    >
      <style dangerouslySetInnerHTML={{ __html: styles }} />

      <div className="nr-hero-page absolute top-0 right-[4%] left-0 grid h-[76%] grid-rows-[minmax(0,1fr)]">
        <TerminalFrame
          title="yourclient.com/account"
          contentClassName="flex min-h-0 flex-1 flex-col p-2.5"
        >
          <div className="relative min-h-0 w-full grow overflow-hidden rounded-md bg-zinc-950">
            <SitePage scene="live" />
            <Widget />
            <Cursor />
          </div>
        </TerminalFrame>
      </div>

      <div className="nr-hero-inbox absolute top-[14%] right-0 bottom-0 left-[8%] grid grid-rows-[minmax(0,1fr)]">
        <TerminalFrame
          title="Inbox · Feedback #131"
          contentClassName="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2.5 font-mono text-[10px] leading-4 @[32rem]:gap-3 @[32rem]:p-4 @[32rem]:text-xs @[32rem]:leading-5"
        >
          <Report />
        </TerminalFrame>
      </div>
    </div>
  );
}

type SitePageProps = {
  scene: Scene;
};

// Drawn live with its labels, and again at thumbnail size inside the replay.
function SitePage({ scene }: SitePageProps) {
  const live = scene === "live";

  return (
    <div className="absolute inset-0">
      {/* Navigation */}
      <div className="absolute inset-x-0 top-0 flex h-[12%] items-center gap-[3%] border-b border-zinc-800 px-[4%]">
        <span className="h-[30%] w-[10%] rounded-[2px] bg-zinc-700" />
        <span className="ml-auto aspect-square h-[45%] rounded-full bg-zinc-700" />
      </div>

      {/* Sidebar */}
      {NAV_ITEMS.map((label, i) => (
        <span
          key={label}
          className="absolute flex items-center rounded-[3px] px-[1.5%]"
          style={{
            left: `${NAV.left}%`,
            top: `${NAV.top + i * NAV.step}%`,
            width: `${NAV.width}%`,
            height: `${NAV.height}%`,
          }}
        >
          {i < 2 && (
            <span
              className={`nr-hero-${scene}-${i === 0 ? "profile" : "billing"} absolute inset-0 rounded-[3px] bg-zinc-800`}
            />
          )}
          {live ? (
            <span className="relative font-sans text-[9px] leading-none text-zinc-400 @[28rem]:text-[11px]">
              {label}
            </span>
          ) : (
            <span className="relative h-[30%] w-[60%] rounded-[1px] bg-zinc-700" />
          )}
        </span>
      ))}

      <div className={`nr-hero-${scene}-profile absolute inset-0`}>
        <ProfileContent live={live} />
      </div>
      <div className={`nr-hero-${scene}-billing absolute inset-0`}>
        <BillingContent scene={scene} />
      </div>
    </div>
  );
}

type PageContentProps = {
  live: boolean;
};

type PageHeadingProps = {
  live: boolean;
  children: string;
};

function PageHeading({ live, children }: PageHeadingProps) {
  if (!live) {
    return (
      <span className="absolute top-[21%] left-[26%] h-[5%] w-[14%] rounded-[2px] bg-zinc-700" />
    );
  }
  return (
    <span className="absolute top-[19%] left-[26%] font-sans text-[11px] leading-none font-medium text-zinc-200 @[28rem]:text-sm">
      {children}
    </span>
  );
}

function ProfileContent({ live }: PageContentProps) {
  return (
    <>
      <PageHeading live={live}>Profile</PageHeading>
      <span className="absolute top-[32%] left-[26%] aspect-square h-[14%] rounded-full bg-zinc-800" />
      {[52, 70].map((top) => (
        <span key={top}>
          <span
            className="absolute left-[26%] h-[3%] w-[10%] rounded-[1px] bg-zinc-800"
            style={{ top: `${top}%` }}
          />
          <span
            className="absolute left-[26%] h-[9%] w-[44%] rounded-[3px] border border-zinc-800 bg-zinc-900"
            style={{ top: `${top + 5}%` }}
          />
        </span>
      ))}
    </>
  );
}

type BillingContentProps = {
  scene: Scene;
};

function BillingContent({ scene }: BillingContentProps) {
  const live = scene === "live";

  return (
    <>
      <PageHeading live={live}>Billing</PageHeading>
      {PLANS.map(({ key, name, price, left }) => (
        <div
          key={key}
          className="absolute flex flex-col justify-center gap-1 rounded-[4px] border border-zinc-800 bg-zinc-900 px-[2.5%]"
          style={{
            left: `${left}%`,
            top: `${PLAN.top}%`,
            width: `${PLAN.width}%`,
            height: `${PLAN.height}%`,
          }}
        >
          <span
            className={`nr-hero-${scene}-${key} absolute -inset-px rounded-[4px] border border-zinc-400`}
          />
          {live ? (
            <>
              <span className="font-sans text-[9px] leading-none font-medium text-zinc-200 @[28rem]:text-[11px]">
                {name}
              </span>
              <span className="font-sans text-[8px] leading-none text-zinc-500 @[28rem]:text-[10px]">
                {price}
              </span>
            </>
          ) : (
            <>
              <span className="h-[14%] w-[55%] rounded-[1px] bg-zinc-600" />
              <span className="h-[10%] w-[40%] rounded-[1px] bg-zinc-800" />
            </>
          )}
        </div>
      ))}
      <span
        className="nr-hero-press absolute flex items-center justify-center rounded-[3px] bg-zinc-200 font-sans text-[9px] leading-none font-medium text-zinc-900 @[28rem]:text-[11px]"
        style={{
          left: `${SAVE.left}%`,
          top: `${SAVE.top}%`,
          width: `${SAVE.width}%`,
          height: `${SAVE.height}%`,
        }}
      >
        {live && "Save"}
      </span>
    </>
  );
}

function Cursor() {
  return (
    <>
      {CLICKS.map(({ at, point }, i) => (
        <span
          key={at}
          className={`nr-hero-ripple-${i} absolute size-5 rounded-full border-2 border-zinc-300/80`}
          style={{ left: point.x, top: point.y }}
        />
      ))}
      <span className="nr-hero-cursor absolute">
        <MousePointer2Icon className="nr-hero-cursor-fade -mt-[3px] -ml-[3px] size-4 fill-zinc-100 text-zinc-900" />
      </span>
    </>
  );
}

// The Faster Fixes widget, in its states: the button, the toolbar, the cards
// of the narrated flow and the pill that stands in while recording.
function Widget() {
  return (
    <div className="font-sans">
      <span
        className="nr-hero-button absolute flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
        style={{ right: INSET, bottom: INSET, width: BUTTON, height: BUTTON }}
      >
        <MessageSquareIcon className="size-3" />
      </span>

      <div
        className="nr-hero-toolbar absolute flex flex-col items-center rounded-full bg-primary text-primary-foreground shadow-lg"
        style={{
          right: INSET,
          bottom: INSET,
          width: BUTTON,
          height: TOOLBAR_HEIGHT,
          paddingBlock: TOOLBAR_PAD,
        }}
      >
        {[MicIcon, ListIcon, EyeIcon, XIcon].map((Icon, i) => (
          <span
            key={Icon.displayName ?? i}
            className={`flex w-full items-center justify-center ${i === 0 ? "text-white" : "text-white/70"}`}
            style={{ height: CONTROL }}
          >
            <Icon className="size-3" />
          </span>
        ))}
      </div>

      <WidgetCard className="nr-hero-intro" title="Record with your voice">
        <span className="text-zinc-400">
          The page as displayed and your voice are recorded and sent to the
          team.
        </span>
        <CardButton>Start recording</CardButton>
      </WidgetCard>

      <WidgetCard className="nr-hero-ready" title="Recording ready">
        <span className="text-zinc-400">{DURATION_SECONDS} s</span>
        <CardButton>Send</CardButton>
      </WidgetCard>

      <WidgetCard className="nr-hero-sent">
        <span className="flex items-center gap-1.5 text-zinc-200">
          <CheckIcon className="size-3 text-emerald-400" />
          Recording sent.
        </span>
      </WidgetCard>

      <RecordingPill />
      <Waveform />
    </div>
  );
}

type WidgetCardProps = {
  className: string;
  title?: string;
  children: ReactNode;
};

function WidgetCard({ className, title, children }: WidgetCardProps) {
  return (
    <div
      className={`${className} absolute flex flex-col gap-1 rounded-md border border-zinc-800 bg-[#1c1c1c] text-[9px] leading-3 shadow-xl @[28rem]:text-[10px] @[28rem]:leading-[13px]`}
      style={{
        right: CARD_RIGHT,
        bottom: INSET,
        width: CARD_WIDTH,
        padding: CARD_PAD,
      }}
    >
      {title !== undefined && (
        <span className="font-semibold text-zinc-100">{title}</span>
      )}
      {children}
    </div>
  );
}

type CardButtonProps = {
  children: string;
};

function CardButton({ children }: CardButtonProps) {
  return (
    <span
      className="mt-1 flex items-center justify-center rounded-[4px] bg-primary font-medium text-primary-foreground"
      style={{ height: CARD_BUTTON }}
    >
      {children}
    </span>
  );
}

function RecordingPill() {
  return (
    <div
      className="nr-hero-pill absolute flex flex-col items-center rounded-full border border-zinc-800 bg-[#1c1c1c] text-zinc-200 shadow-lg"
      style={{
        right: INSET,
        bottom: INSET,
        width: BUTTON,
        paddingTop: 7,
        paddingBottom: TOOLBAR_PAD,
      }}
    >
      <span className="nr-hero-pulse size-[7px] rounded-full bg-red-500" />
      <span className="mt-1 grid font-mono text-[7px] leading-none tabular-nums">
        {Array.from({ length: DURATION_SECONDS }, (_, i) => (
          <span key={i} className={`nr-hero-elapsed-${i} [grid-area:1/1]`}>
            {formatSeconds(i)}
          </span>
        ))}
      </span>
      <span
        className="flex items-center justify-center"
        style={{ height: PILL_ROW }}
      >
        <span className="size-2 rounded-[1px] bg-zinc-200" />
      </span>
      <span
        className="flex items-center justify-center"
        style={{ height: PILL_ROW }}
      >
        <XIcon className="size-3 text-zinc-400" />
      </span>
    </div>
  );
}

function Waveform() {
  return (
    <div
      className="nr-hero-wave absolute flex items-center gap-1.5 rounded-md border border-zinc-800 bg-[#1c1c1c] px-2 shadow-lg"
      style={{ right: CARD_RIGHT, bottom: INSET, height: 24 }}
    >
      <MicIcon className="size-3 shrink-0 text-zinc-400" />
      <span className="nr-hero-voice flex h-3.5 items-center gap-[2px]">
        {WAVE_BARS.map((height, i) => (
          <span
            key={i}
            className="nr-hero-bar w-[2px] rounded-full bg-zinc-300"
            style={{
              height: `${height * 100}%`,
              animationDelay: `-${((i * 0.17) % 0.45).toFixed(2)}s`,
            }}
          />
        ))}
      </span>
    </div>
  );
}

function Report() {
  return (
    <>
      <div className="flex shrink-0 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <span className="text-zinc-500">Marc · just now</span>
          <span className="flex items-center gap-1 rounded-[3px] border border-zinc-700 px-1 text-[9px] leading-3.5 text-zinc-400">
            <MicIcon className="size-2.5" />
            {formatSeconds(DURATION_SECONDS)}
          </span>
          <span className="rounded-[3px] bg-primary/35 px-1 text-[9px] leading-3.5 text-[color:oklch(from_var(--color-primary)_0.78_c_h)]">
            new
          </span>
        </div>
        <p className="truncate font-sans text-[11px] leading-4 text-zinc-200 @[32rem]:text-sm @[32rem]:leading-5">
          {SENTENCES[0].text}
        </p>
      </div>

      <div className="grid min-h-0 grid-cols-[48%_1fr] gap-2.5 border-t border-zinc-800 pt-2.5 @[32rem]:grid-cols-[49%_1fr] @[32rem]:gap-4 @[32rem]:pt-4">
        <div className="flex min-w-0 flex-col gap-1 @[32rem]:gap-1.5">
          <span className="text-zinc-600">replay</span>
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[3px] border border-zinc-800 bg-zinc-950">
            <SitePage scene="replay" />
            <MousePointer2Icon className="nr-hero-replay-cursor absolute -mt-px -ml-px size-2.5 fill-zinc-100 text-zinc-900" />
          </div>
          <ReplayScrubber />
        </div>

        <div className="flex min-w-0 flex-col gap-1 @[32rem]:gap-1.5">
          <span className="text-zinc-600">transcript</span>
          {SENTENCES.map(({ at, text }, i) => (
            <div key={at} className={`nr-hero-line-${i} flex min-w-0 gap-1.5`}>
              <span className="shrink-0 text-[color:oklch(from_var(--color-primary)_0.78_c_h)] tabular-nums">
                {formatSeconds(secondsAt(at))}
              </span>
              <span className="min-w-0 font-sans text-zinc-200">{text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Only where there is room: the request behind the Save click. */}
      <div className="nr-hero-request hidden min-w-0 shrink-0 items-center gap-2 border-t border-zinc-800 pt-3 @[34rem]:flex">
        <span className="w-16 shrink-0 text-zinc-600">network</span>
        <span className="truncate text-zinc-300">
          PATCH /api/billing <span className="text-red-400">500</span>
        </span>
        <span className="ml-auto shrink-0 text-[color:oklch(from_var(--color-primary)_0.78_c_h)] tabular-nums">
          {formatSeconds(secondsAt(SAVE_CLICK))}
        </span>
      </div>
    </>
  );
}

function ReplayScrubber() {
  return (
    <div className="flex items-center gap-1.5">
      <PlayIcon className="size-2.5 shrink-0 fill-zinc-300 text-zinc-300" />
      <span className="relative h-0.5 min-w-0 flex-1 rounded-full bg-zinc-800">
        {SENTENCES.map(({ at }) => (
          <span
            key={at}
            className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-[color:oklch(from_var(--color-primary)_0.78_c_h)]/70"
            style={{ left: `${(secondsAt(at) / DURATION_SECONDS) * 100}%` }}
          />
        ))}
        <span className="nr-hero-playhead absolute top-1/2 h-2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100" />
      </span>
      <span className="shrink-0 text-zinc-500 tabular-nums">
        {formatSeconds(DURATION_SECONDS)}
      </span>
    </div>
  );
}
