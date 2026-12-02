import { TerminalFrame } from "@/app/(public)/(home)/_features/how-it-works/flow-animations";
import {
  LanguagesIcon,
  MicIcon,
  MousePointer2Icon,
  PlayIcon,
} from "lucide-react";

const CYCLE = 20;

// Percentages of the cycle. The replay runs in real time between PLAY_START
// and PLAY_END, so a second of the Recording is a second on screen.
const PLAY_START = 4;
const PLAY_END = 84;
const RESET = 94;

// Length of a fade in or out, in percentages of the cycle.
const FADE = 2;

const RECORDING_SECONDS = 16;

function at(seconds: number) {
  return PLAY_START + (seconds / RECORDING_SECONDS) * (PLAY_END - PLAY_START);
}

const SENTENCES = [
  {
    start: 2,
    end: 5,
    text: "I'm on the pricing page and want to upgrade.",
  },
  { start: 6, end: 8.5, text: "I click Upgrade on the Pro plan." },
  {
    start: 9,
    end: 12,
    text: "Nothing happens, the button doesn't respond.",
  },
  { start: 13, end: 15.5, text: "I expected the checkout to open." },
] as const;

// The frame the reduced-motion block freezes: the third sentence is being
// said while the pointer rests on the button it describes.
const FROZEN_SECONDS = 10.6;
const FROZEN_SENTENCE = 2;

// Page elements and pointer stops, as percentages of the replay viewport.
const UPGRADE_BUTTON = { left: 41, top: 78, width: 18, height: 10 };
const REST_POINT = { x: 80, y: 22 };
const END_POINT = { x: 61, y: 66 };
const UPGRADE_POINT = {
  x: UPGRADE_BUTTON.left + UPGRADE_BUTTON.width / 2,
  y: UPGRADE_BUTTON.top + UPGRADE_BUTTON.height / 2,
};

// Pointer stops, in seconds of the Recording. A stop with `click` shows a
// ripple and presses the button on arrival.
const CURSOR_PATH = [
  { seconds: 0, ...REST_POINT, click: false },
  { seconds: 2, ...REST_POINT, click: false },
  { seconds: 3.4, x: 60, y: 30, click: false },
  { seconds: 4.8, x: 27, y: 56, click: false },
  { seconds: 6, x: 47, y: 58, click: false },
  { seconds: 7, ...UPGRADE_POINT, click: false },
  { seconds: 7.5, ...UPGRADE_POINT, click: true },
  { seconds: 9.8, ...UPGRADE_POINT, click: true },
  { seconds: FROZEN_SECONDS, ...UPGRADE_POINT, click: true },
  { seconds: 12.6, ...UPGRADE_POINT, click: false },
  { seconds: 14.2, ...END_POINT, click: false },
  { seconds: RECORDING_SECONDS, ...END_POINT, click: false },
] as const;

const CLICKS = CURSOR_PATH.filter(({ click }) => click);

const ZINC_600 = "rgb(82 82 91)";
const ZINC_400 = "rgb(161 161 170)";
const ZINC_100 = "rgb(244 244 245)";
const PRIMARY_TINT = "oklch(from var(--color-primary) l c h / 0.3)";
const CLEAR = "oklch(from var(--color-primary) l c h / 0)";

const UPCOMING = `color: ${ZINC_600}; background-color: ${CLEAR};`;
const SAYING = `color: ${ZINC_100}; background-color: ${PRIMARY_TINT};`;
const SAID = `color: ${ZINC_400}; background-color: ${CLEAR};`;

// The clock is a column of whole seconds, one line each, moved a line per second.
const CLOCK_LINE = "0.75rem";

const ARIA_LABEL =
  "Animation showing a narrated Recording in the Faster Fixes inbox. The report has no written note, so its title is the first sentence the client said. The replay of a pricing page plays above the transcript, detected as English. As the playhead reaches each timestamp, the matching sentence lights up while the pointer does what it describes: at 0:02, I'm on the pricing page and want to upgrade, as the pointer moves over the plans. At 0:06, I click Upgrade on the Pro plan, as it clicks the button. At 0:09, Nothing happens, the button doesn't respond, as it clicks twice more and nothing changes. At 0:13, I expected the checkout to open.";

function formatSeconds(seconds: number) {
  return `0:${String(Math.floor(seconds)).padStart(2, "0")}`;
}

function percent(value: number) {
  return `${value.toFixed(2)}%`;
}

function scrubberPosition(seconds: number) {
  return (seconds / RECORDING_SECONDS) * 100;
}

function cursorKeyframes() {
  const stops = CURSOR_PATH.map(
    ({ seconds, x, y }) =>
      `${percent(at(seconds))} { left: ${x}%; top: ${y}%; }`,
  ).join("\n  ");
  return `@keyframes nr-sync-cursor {
  0% { left: ${REST_POINT.x}%; top: ${REST_POINT.y}%; }
  ${stops}
  100% { left: ${END_POINT.x}%; top: ${END_POINT.y}%; }
}
.nr-sync-cursor { left: ${REST_POINT.x}%; top: ${REST_POINT.y}%; animation: nr-sync-cursor ${CYCLE}s ease-in-out infinite; }`;
}

function clickKeyframes() {
  const ripples = CLICKS.map(
    ({ seconds }, i) => `@keyframes nr-sync-ripple-${i} {
  0%, ${percent(at(seconds) - 0.3)} { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  ${percent(at(seconds))} { opacity: 1; transform: translate(-50%, -50%) scale(0.3); }
  ${percent(at(seconds) + 3)}, 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.6); }
}
.nr-sync-ripple-${i} { opacity: 0; animation: nr-sync-ripple-${i} ${CYCLE}s ease-out infinite; }`,
  ).join("\n");
  const presses = CLICKS.map(
    ({ seconds }) =>
      `${percent(at(seconds) - 0.3)} { transform: scale(1); }
  ${percent(at(seconds))} { transform: scale(0.92); }
  ${percent(at(seconds) + 1)} { transform: scale(1); }`,
  ).join("\n  ");
  return `${ripples}
@keyframes nr-sync-press {
  0% { transform: scale(1); }
  ${presses}
  100% { transform: scale(1); }
}
.nr-sync-press { animation: nr-sync-press ${CYCLE}s ease-out infinite; }`;
}

// The playhead runs with the Recording, then rewinds under the veil.
function playheadKeyframes() {
  const stops = (property: string) => `0%, ${PLAY_START}% { ${property}: 0%; }
  ${PLAY_END}%, ${RESET}% { ${property}: 100%; }
  ${RESET + 3}%, 100% { ${property}: 0%; }`;
  return `@keyframes nr-sync-playhead {\n  ${stops("left")}\n}
@keyframes nr-sync-progress {\n  ${stops("width")}\n}
@keyframes nr-sync-clock {
  0% { transform: translateY(0); }
  ${PLAY_START}% { transform: translateY(0); animation-timing-function: steps(${RECORDING_SECONDS}, jump-end); }
  ${PLAY_END}%, ${RESET + 3}% { transform: translateY(calc(-${RECORDING_SECONDS} * ${CLOCK_LINE})); }
  ${RESET + 3.01}%, 100% { transform: translateY(0); }
}
.nr-sync-playhead { left: 0; animation: nr-sync-playhead ${CYCLE}s linear infinite; }
.nr-sync-progress { width: 0; animation: nr-sync-progress ${CYCLE}s linear infinite; }
.nr-sync-clock { animation: nr-sync-clock ${CYCLE}s linear infinite; }`;
}

// Each sentence is upcoming, then lit while it is said, then read.
function sentenceKeyframes() {
  return SENTENCES.map(({ start, end }, i) => {
    const from = at(start);
    const until = at(end);
    return `@keyframes nr-sync-line-${i} {
  0%, ${percent(from - 0.6)} { ${UPCOMING} }
  ${percent(from)}, ${percent(until)} { ${SAYING} }
  ${percent(until + 1)}, ${RESET}% { ${SAID} }
  ${RESET + 3}%, 100% { ${UPCOMING} }
}
@keyframes nr-sync-bar-${i} {
  0%, ${percent(from - 0.6)} { opacity: 0; }
  ${percent(from)}, ${percent(until)} { opacity: 1; }
  ${percent(until + 1)}, 100% { opacity: 0; }
}
.nr-sync-line-${i} { ${UPCOMING} animation: nr-sync-line-${i} ${CYCLE}s ease-out infinite; }
.nr-sync-bar-${i} { opacity: 0; animation: nr-sync-bar-${i} ${CYCLE}s ease-out infinite; }`;
  }).join("\n");
}

function frozenSentence(i: number) {
  if (i === FROZEN_SENTENCE) return SAYING;
  return i < FROZEN_SENTENCE ? SAID : UPCOMING;
}

const styles = `
${cursorKeyframes()}
${clickKeyframes()}
${playheadKeyframes()}
${sentenceKeyframes()}

@keyframes nr-sync-veil {
  0% { opacity: 1; }
  ${FADE}%, ${RESET}% { opacity: 0; }
  ${RESET + 3}%, 100% { opacity: 1; }
}
.nr-sync-veil { animation: nr-sync-veil ${CYCLE}s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  .nr-sync-cursor { animation: none; left: ${UPGRADE_POINT.x}%; top: ${UPGRADE_POINT.y}%; }
  .nr-sync-playhead { animation: none; left: ${percent(scrubberPosition(FROZEN_SECONDS))}; }
  .nr-sync-progress { animation: none; width: ${percent(scrubberPosition(FROZEN_SECONDS))}; }
  .nr-sync-clock { animation: none; transform: translateY(calc(-${Math.floor(FROZEN_SECONDS)} * ${CLOCK_LINE})); }
  ${SENTENCES.map((_, i) => `.nr-sync-line-${i} { animation: none; ${frozenSentence(i)} }`).join("\n  ")}
  ${SENTENCES.map((_, i) => `.nr-sync-bar-${i}`).join(", ")} { animation: none; opacity: 0; }
  .nr-sync-bar-${FROZEN_SENTENCE} { opacity: 1; }
  ${CLICKS.map((_, i) => `.nr-sync-ripple-${i}`).join(", ")}, .nr-sync-veil { animation: none; opacity: 0; }
  .nr-sync-press { animation: none; }
}
`;

export function TranscriptSyncAnimation() {
  return (
    <div role="img" aria-label={ARIA_LABEL} className="@container w-full">
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <TerminalFrame
        title="Inbox · yourapp.com/pricing"
        contentClassName="flex flex-col"
      >
        <ReportHeader />
        <ReplayViewport />
        <Scrubber />
        <Transcript />
      </TerminalFrame>
    </div>
  );
}

function ReportHeader() {
  return (
    <div className="flex items-start gap-2 border-b border-zinc-800 px-3 py-2.5">
      <span className="mt-px inline-flex shrink-0 items-center gap-1 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-px font-mono text-[10px] leading-4 text-zinc-400 tabular-nums">
        <MicIcon className="size-3" />
        {formatSeconds(RECORDING_SECONDS)}
      </span>
      <span className="min-w-0 text-[12px] leading-5 font-medium text-zinc-200 @md:text-[13px]">
        {SENTENCES[0].text}
      </span>
    </div>
  );
}

function ReplayViewport() {
  return (
    <div className="relative aspect-[2/1] overflow-hidden bg-zinc-950 @md:aspect-[5/2]">
      <PricingPage />

      {CLICKS.map(({ seconds, x, y }, i) => (
        <span
          key={seconds}
          className={`nr-sync-ripple-${i} absolute mt-[3px] ml-[3px] size-5 rounded-full border-2 border-zinc-300/80`}
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      ))}

      <MousePointer2Icon className="nr-sync-cursor absolute size-4 fill-zinc-100 text-zinc-900" />

      <div className="nr-sync-veil absolute inset-0 bg-zinc-950" />
    </div>
  );
}

const PLANS = [
  { key: "free", left: 12, featured: false },
  { key: "pro", left: 38.5, featured: true },
  { key: "team", left: 65, featured: false },
] as const;

function PricingPage() {
  return (
    <div className="absolute inset-0">
      {/* Navigation */}
      <div className="absolute inset-x-0 top-0 flex h-[11%] items-center gap-[3%] border-b border-zinc-800 px-[5%]">
        <span className="h-[30%] w-[9%] rounded-[2px] bg-zinc-700" />
        <span className="ml-auto h-[22%] w-[6%] rounded-[2px] bg-zinc-800" />
        <span className="h-[22%] w-[6%] rounded-[2px] bg-zinc-800" />
        <span className="aspect-square h-[45%] rounded-full bg-zinc-700" />
      </div>

      {/* Heading */}
      <span className="absolute top-[19%] left-[36%] h-[5%] w-[28%] rounded-[2px] bg-zinc-700" />
      <span className="absolute top-[28%] left-[30%] h-[3%] w-[40%] rounded-[2px] bg-zinc-800" />

      {PLANS.map(({ key, left, featured }) => (
        <div
          key={key}
          className={`absolute top-[38%] h-[56%] w-[23%] rounded-[4px] border bg-zinc-900 ${featured ? "border-zinc-600" : "border-zinc-800"}`}
          style={{ left: `${left}%` }}
        >
          <div className="absolute inset-x-[10%] top-[9%] flex h-[42%] flex-col gap-[9%]">
            {featured ? (
              <span className="text-[8px] leading-none font-medium text-zinc-300 @md:text-[10px]">
                Pro
              </span>
            ) : (
              <span className="h-[14%] w-[35%] shrink-0 rounded-[1px] bg-zinc-700" />
            )}
            <span className="h-[20%] w-[45%] shrink-0 rounded-[2px] bg-zinc-700" />
            <span className="h-[9%] w-[80%] shrink-0 rounded-[1px] bg-zinc-800" />
            <span className="h-[9%] w-[65%] shrink-0 rounded-[1px] bg-zinc-800" />
          </div>
          {featured ? null : (
            <span className="absolute inset-x-[10%] top-[71%] h-[18%] rounded-[3px] border border-zinc-700" />
          )}
        </div>
      ))}

      <span
        className="nr-sync-press absolute flex items-center justify-center rounded-[3px] bg-zinc-200 text-[8px] leading-none font-medium whitespace-nowrap text-zinc-900 @md:text-[10px]"
        style={{
          left: `${UPGRADE_BUTTON.left}%`,
          top: `${UPGRADE_BUTTON.top}%`,
          width: `${UPGRADE_BUTTON.width}%`,
          height: `${UPGRADE_BUTTON.height}%`,
        }}
      >
        Upgrade
      </span>
    </div>
  );
}

function Scrubber() {
  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-zinc-800 px-3 py-1.5 font-mono text-[9px] leading-3 text-zinc-500 @md:text-[10px]">
      <PlayIcon className="size-2.5 shrink-0 fill-zinc-400 text-zinc-400" />
      <span className="h-3 shrink-0 overflow-hidden text-zinc-300 tabular-nums">
        <span className="nr-sync-clock flex flex-col">
          {Array.from({ length: RECORDING_SECONDS + 1 }, (_, second) => (
            <span key={second} className="h-3">
              {formatSeconds(second)}
            </span>
          ))}
        </span>
      </span>
      <div className="relative h-3 min-w-0 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-zinc-800" />
        {/* Speech band: one segment per sentence */}
        {SENTENCES.map(({ start, end }) => (
          <span
            key={start}
            className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-[1px] bg-primary/70"
            style={{
              left: `${scrubberPosition(start)}%`,
              width: `${scrubberPosition(end) - scrubberPosition(start)}%`,
            }}
          />
        ))}
        <span className="nr-sync-progress absolute top-1/2 left-0 h-0.5 -translate-y-1/2 rounded-full bg-zinc-500" />
        <span className="nr-sync-playhead absolute top-1/2 h-2.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100" />
      </div>
      <span className="shrink-0 tabular-nums">
        {formatSeconds(RECORDING_SECONDS)}
      </span>
    </div>
  );
}

function Transcript() {
  return (
    <div className="flex flex-col gap-1 border-t border-zinc-800 px-2 pt-2 pb-2.5">
      <div className="flex items-center justify-between px-1 font-mono text-[10px] leading-4 text-zinc-500">
        <span>Transcript</span>
        <span className="flex items-center gap-1">
          <LanguagesIcon className="size-3" />
          English
        </span>
      </div>
      <ol className="flex flex-col">
        {SENTENCES.map(({ start, text }, i) => (
          <li
            key={start}
            className={`nr-sync-line-${i} relative flex gap-2.5 rounded-[4px] px-2 py-1 text-[11px] leading-4 @md:text-[12px]`}
          >
            <span
              className={`nr-sync-bar-${i} absolute inset-y-1 left-0 w-0.5 rounded-full bg-[color:oklch(from_var(--color-primary)_0.78_c_h)]`}
            />
            <span className="shrink-0 font-mono tabular-nums opacity-80">
              {formatSeconds(start)}
            </span>
            <span className="min-w-0">{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
