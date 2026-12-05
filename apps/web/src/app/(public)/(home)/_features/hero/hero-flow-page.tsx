import { CheckIcon } from "lucide-react";
import { TerminalFrame } from "../how-it-works/flow-animations";
import { lerp, PINS, T, typedSubstring } from "./hero-flow-timeline";

const COLLABORATOR = { name: "Marie, CEO", color: "#ec4899" }; // pink-500
const CURSOR_REST = { x: 92, y: 92 };

const PIN_TIMINGS = [
  {
    click: T.pin1Click,
    bubbleStart: T.bubble1Start,
    bubbleEnd: T.bubble1End,
    bubbleFade: T.bubble1Fade,
    fix: T.fix1,
    resolvedFade: T.bubble1Resolved,
  },
  {
    click: T.pin2Click,
    bubbleStart: T.bubble2Start,
    bubbleEnd: T.bubble2End,
    bubbleFade: T.bubble2Fade,
    fix: T.fix2,
    resolvedFade: T.bubble2Resolved,
  },
] as const;

function cursorPosition(elapsed: number) {
  if (elapsed < T.toPin1) {
    return lerp(CURSOR_REST, PINS[0], elapsed / T.toPin1);
  }
  if (elapsed < T.bubble1Fade) return PINS[0];
  if (elapsed < T.toPin2) {
    return lerp(
      PINS[0],
      PINS[1],
      (elapsed - T.bubble1Fade) / (T.toPin2 - T.bubble1Fade),
    );
  }
  if (elapsed < T.bubble2Fade) return PINS[1];
  if (elapsed < T.exit) {
    return lerp(
      PINS[1],
      CURSOR_REST,
      (elapsed - T.bubble2Fade) / (T.exit - T.bubble2Fade),
    );
  }
  return null;
}

type HeroFlowPageProps = {
  elapsed: number;
};

// The client's side: a Reviewer drops two pins on the page, and each one turns
// green when the agent resolves its Feedback.
export function HeroFlowPage({ elapsed }: HeroFlowPageProps) {
  const cursor = cursorPosition(elapsed);

  return (
    <TerminalFrame
      title="yourapp.com"
      contentClassName="relative px-4 py-3 h-[220px]"
    >
      <PageBars />
      {PINS.map((pin, index) => {
        const timing = PIN_TIMINGS[index];
        if (!timing || elapsed < timing.click) return null;
        const resolved = elapsed >= timing.fix;

        return (
          <div key={pin.file}>
            <Pin
              x={pin.x}
              y={pin.y}
              resolved={resolved}
              showRing={elapsed < timing.click + 400}
            />
            {elapsed >= timing.bubbleStart && elapsed < timing.bubbleFade && (
              <Bubble
                x={pin.x}
                y={pin.y}
                text={typedSubstring(
                  pin.message,
                  timing.bubbleStart,
                  timing.bubbleEnd,
                  elapsed,
                )}
              />
            )}
            {resolved && elapsed < timing.resolvedFade && (
              <Bubble x={pin.x} y={pin.y} text={`✓ ${pin.file}`} resolved />
            )}
          </div>
        );
      })}
      {cursor && <Cursor x={cursor.x} y={cursor.y} />}
    </TerminalFrame>
  );
}

type CursorProps = { x: number; y: number };

function Cursor({ x, y }: CursorProps) {
  return (
    <div
      className="pointer-events-none absolute z-20 transition-[left,top] duration-75 ease-out"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" className="drop-shadow">
        <path
          d="M2 2 L2 15.5 L5.8 11.8 L9 18 L11.6 17 L8.5 10.8 L14.5 10 Z"
          fill={COLLABORATOR.color}
          stroke="white"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="absolute top-[16px] left-[14px] rounded-[4px] px-1.5 py-0.5 font-sans text-[10px] font-medium whitespace-nowrap text-white shadow-sm"
        style={{ backgroundColor: COLLABORATOR.color }}
      >
        {COLLABORATOR.name}
      </span>
    </div>
  );
}

type PinProps = {
  x: number;
  y: number;
  resolved: boolean;
  showRing: boolean;
};

function Pin({ x, y, resolved, showRing }: PinProps) {
  return (
    <div
      className="hfa-pin absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      {showRing && (
        <span className="hfa-ring absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-400/60" />
      )}
      <div
        className={`flex size-3 items-center justify-center rounded-full transition-colors duration-300 ${
          resolved ? "bg-emerald-400" : "bg-amber-400"
        }`}
        style={{
          boxShadow: resolved
            ? "0 0 6px rgb(52 211 153 / 0.5)"
            : "0 0 6px rgb(251 191 36 / 0.4)",
        }}
      >
        {resolved && <CheckIcon className="size-2.5 text-zinc-900" />}
      </div>
    </div>
  );
}

type BubbleProps = {
  x: number;
  y: number;
  text: string;
  resolved?: boolean;
};

function Bubble({ x, y, text, resolved }: BubbleProps) {
  return (
    <div
      className={`absolute z-10 rounded border px-2 py-1 whitespace-nowrap ${
        resolved
          ? "border-emerald-700/50 bg-emerald-950/80"
          : "border-zinc-700 bg-zinc-800"
      }`}
      style={{ left: `calc(${x}% + 14px)`, top: `calc(${y}% - 10px)` }}
    >
      <p
        className={`font-mono text-[10px] ${
          resolved ? "text-emerald-300" : "text-zinc-300"
        }`}
      >
        {text}
        {!resolved && text.length > 0 && <span className="hfa-caret">▍</span>}
      </p>
    </div>
  );
}

function PageBars() {
  return (
    <div className="flex h-full flex-col">
      {/* Nav */}
      <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2">
        <div className="flex items-center gap-2">
          <div className="size-2.5 rounded-sm bg-zinc-600" />
          <div className="h-1 w-5 rounded-[2px] bg-zinc-700" />
          <div className="h-1 w-5 rounded-[2px] bg-zinc-800" />
          <div className="h-1 w-5 rounded-[2px] bg-zinc-800" />
          <div className="h-1 w-5 rounded-[2px] bg-zinc-800" />
        </div>
        <div className="h-3 w-10 rounded-sm border border-zinc-700 bg-zinc-800" />
      </div>

      {/* Hero */}
      <div className="mt-3 flex flex-col gap-1.5">
        <div className="h-2.5 w-[55%] rounded-[2px] bg-zinc-600" />
        <div className="h-2.5 w-[35%] rounded-[2px] bg-zinc-600" />
        <div className="mt-1 h-1 w-[70%] rounded-[2px] bg-zinc-800/60" />
        <div className="h-1 w-[55%] rounded-[2px] bg-zinc-800/60" />
        {/* CTA: pin 1 lands here */}
        <div className="mt-1 flex h-4 w-16 items-center justify-center rounded-sm bg-zinc-700">
          <div className="h-1 w-8 rounded-[1px] bg-zinc-500" />
        </div>
      </div>

      {/* Feature cards */}
      <div className="mt-auto grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-1 rounded border border-zinc-800 bg-zinc-900/60 p-1.5"
          >
            <div className="size-2 rounded-sm bg-zinc-700" />
            <div className="h-1 w-[70%] rounded-[2px] bg-zinc-700" />
            <div className="h-[3px] w-full rounded-[1px] bg-zinc-800/70" />
            <div className="h-[3px] w-[80%] rounded-[1px] bg-zinc-800/70" />
            {/* Mini-button: pin 2 lands on the middle card's button */}
            <div className="mt-0.5 h-2 w-7 rounded-[2px] bg-zinc-700" />
          </div>
        ))}
      </div>
    </div>
  );
}
