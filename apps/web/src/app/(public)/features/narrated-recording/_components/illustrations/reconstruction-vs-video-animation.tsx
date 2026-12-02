import { TerminalFrame } from "@/app/(public)/(home)/_features/how-it-works/flow-animations";
import { MousePointer2Icon, PlayIcon } from "lucide-react";
import type { ReactNode } from "react";

const CYCLE = 12;

// Percentages of the cycle. The playhead crosses both timelines linearly over
// the whole cycle, so an event at N% sits at N% of the track.
const CLICK_EXPRESS = 22;
const CLICK_PAY = 48;
const POST_ERROR = 52;
const TYPE_ERROR = 58;
const NOTIFY_IN = 30;
const NOTIFY_OUT = 72;
const RESET = 94;

// Length of a fade in or out, in percentages of the cycle.
const FADE = 2;

// Frame the reduced-motion block freezes on: just after both errors.
const FROZEN_AT = 64;

// Page elements and cursor stops, as percentages of the page viewport.
const SHIPPING_OPTION = { left: 5, width: 48, height: 11 };
const STANDARD_TOP = 40;
const EXPRESS_TOP = 54;
const PAY_BUTTON = { left: 62, top: 74, width: 31, height: 11 };

const REST_POINT = { x: 84, y: 24 };
const EXPRESS_POINT = { x: 8, y: 59.5 };
const PAY_POINT = { x: 76, y: 79.5 };

// A stop with `click` shows a ripple on arrival.
const CURSOR_PATH = [
  { at: 0, ...REST_POINT, click: false },
  { at: 4, ...REST_POINT, click: false },
  { at: 13, x: 40, y: 42, click: false },
  { at: CLICK_EXPRESS - 1, ...EXPRESS_POINT, click: false },
  { at: CLICK_EXPRESS, ...EXPRESS_POINT, click: true },
  { at: 27, ...EXPRESS_POINT, click: false },
  { at: 38, x: 58, y: 68, click: false },
  { at: CLICK_PAY - 1.5, ...PAY_POINT, click: false },
  { at: CLICK_PAY, ...PAY_POINT, click: true },
  { at: 58, ...PAY_POINT, click: false },
  { at: 70, x: 70, y: 52, click: false },
  { at: 100, x: 70, y: 52, click: false },
] as const;

const CLICKS = CURSOR_PATH.filter(({ click }) => click);

const MARKERS = [
  { key: "click-express", at: CLICK_EXPRESS, error: false },
  { key: "click-pay", at: CLICK_PAY, error: false },
  { key: "post-error", at: POST_ERROR, error: true },
  { key: "type-error", at: TYPE_ERROR, error: true },
] as const;

// The desktop's browser window shows the same page, scaled down. Its content
// area is square in percentages so the page keeps the viewport's aspect ratio.
const BROWSER_SCALE = 0.56;
const BROWSER = { left: 22, top: 11, width: 56 };
const BROWSER_CHROME = 12;

const ARIA_LABEL =
  "Animation comparing two captures of the same checkout. On the left, a screen recording: a blurred video frame of a whole desktop, with a menu bar, a dock, another window and a notification around a browser too small to read, over a playhead with no events and no console or network history. On the right, a narrated Recording: only the checkout page, sharp. The pointer selects Express shipping, clicks Place order, and the page shows Payment failed. Its timeline marks both clicks and two red errors, which light up as the playhead passes, and its console lists POST /api/orders 500 and a TypeError.";

const HIDDEN = "opacity: 0;";
const SHOWN = "opacity: 1;";

// Classes that show from `at` until the reset, so the reduced-motion block can
// freeze each one in the state it has at FROZEN_AT.
const enterClasses: { name: string; at: number }[] = [];

function enter(name: string, at: number, hidden = HIDDEN, shown = SHOWN) {
  enterClasses.push({ name, at });
  return `@keyframes ${name} {
  0%, ${at}% { ${hidden} }
  ${at + FADE}%, ${RESET}% { ${shown} }
  ${RESET + FADE * 2}%, 100% { ${hidden} }
}
.${name} { ${hidden} animation: ${name} ${CYCLE}s ease-out infinite; }`;
}

function cursorKeyframes() {
  const stops = CURSOR_PATH.map(
    ({ at, x, y }) => `${at}% { left: ${x}%; top: ${y}%; }`,
  ).join("\n  ");
  return `@keyframes nr-recon-cursor {\n  ${stops}\n}
.nr-recon-cursor { left: ${REST_POINT.x}%; top: ${REST_POINT.y}%; animation: nr-recon-cursor ${CYCLE}s ease-in-out infinite; }`;
}

function rippleKeyframes() {
  return CLICKS.map(
    ({ at }, i) => `@keyframes nr-recon-ripple-${i} {
  0%, ${at - 0.5}% { opacity: 0; transform: translate(-50%, -50%) scale(0.3); }
  ${at}% { opacity: 1; transform: translate(-50%, -50%) scale(0.3); }
  ${at + 5}%, 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.6); }
}
.nr-recon-ripple-${i} { opacity: 0; animation: nr-recon-ripple-${i} ${CYCLE}s ease-out infinite; }`,
  ).join("\n");
}

const markerStyles = MARKERS.map(({ key, at }) =>
  enter(
    `nr-recon-marker-${key}`,
    at,
    "opacity: 0; transform: scaleY(0.5);",
    "opacity: 1; transform: none;",
  ),
).join("\n");

const styles = `
${cursorKeyframes()}
${rippleKeyframes()}
${markerStyles}
${enter("nr-recon-express", CLICK_EXPRESS)}
${enter("nr-recon-toast", POST_ERROR, "opacity: 0; transform: translateY(-4px);", "opacity: 1; transform: none;")}
${enter("nr-recon-post", POST_ERROR, "opacity: 0; transform: translateY(2px);", "opacity: 1; transform: none;")}
${enter("nr-recon-type-error", TYPE_ERROR, "opacity: 0; transform: translateY(2px);", "opacity: 1; transform: none;")}

@keyframes nr-recon-playhead {
  0% { left: 0%; }
  100% { left: 100%; }
}

@keyframes nr-recon-progress {
  0% { width: 0%; }
  100% { width: 100%; }
}

@keyframes nr-recon-standard {
  0%, ${CLICK_EXPRESS}% { opacity: 1; }
  ${CLICK_EXPRESS + FADE}%, ${RESET}% { opacity: 0; }
  ${RESET + FADE * 2}%, 100% { opacity: 1; }
}

@keyframes nr-recon-press {
  0%, ${CLICK_PAY - 0.5}% { transform: scale(1); }
  ${CLICK_PAY}% { transform: scale(0.92); }
  ${CLICK_PAY + 1.5}%, 100% { transform: scale(1); }
}

@keyframes nr-recon-notify {
  0%, ${NOTIFY_IN}% { opacity: 0; transform: translateX(12%); }
  ${NOTIFY_IN + FADE}%, ${NOTIFY_OUT}% { opacity: 1; transform: none; }
  ${NOTIFY_OUT + FADE}%, 100% { opacity: 0; transform: translateX(12%); }
}

@keyframes nr-recon-veil {
  0% { opacity: 1; }
  ${FADE}%, ${RESET}% { opacity: 0; }
  ${RESET + 4}%, 100% { opacity: 1; }
}

.nr-recon-playhead { left: 0; animation: nr-recon-playhead ${CYCLE}s linear infinite; }
.nr-recon-progress { width: 0; animation: nr-recon-progress ${CYCLE}s linear infinite; }
.nr-recon-standard { animation: nr-recon-standard ${CYCLE}s ease-out infinite; }
.nr-recon-press { animation: nr-recon-press ${CYCLE}s ease-out infinite; }
.nr-recon-notify { opacity: 0; animation: nr-recon-notify ${CYCLE}s ease-out infinite; }
.nr-recon-veil { opacity: 0; animation: nr-recon-veil ${CYCLE}s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  .nr-recon-cursor { animation: none; left: ${PAY_POINT.x}%; top: ${PAY_POINT.y}%; }
  .nr-recon-playhead { animation: none; left: ${FROZEN_AT}%; }
  .nr-recon-progress { animation: none; width: ${FROZEN_AT}%; }
  .nr-recon-notify { animation: none; opacity: 1; transform: none; }
  ${enterClasses
    .filter(({ at }) => at <= FROZEN_AT)
    .map(({ name }) => `.${name}`)
    .join(", ")} { animation: none; opacity: 1; transform: none; }
  ${CLICKS.map((_, i) => `.nr-recon-ripple-${i}`).join(", ")}, .nr-recon-veil { animation: none; opacity: 0; }
  .nr-recon-press { animation: none; }
  .nr-recon-standard { animation: none; opacity: 0; }
}
`;

export function ReconstructionVsVideoAnimation() {
  return (
    <div
      role="img"
      aria-label={ARIA_LABEL}
      className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2"
    >
      <style dangerouslySetInnerHTML={{ __html: styles }} />
      <ScreenRecordingPane />
      <NarratedRecordingPane />
    </div>
  );
}

type PaneLabelProps = {
  label: string;
  recording: boolean;
};

function PaneLabel({ label, recording }: PaneLabelProps) {
  return (
    <span className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
      {recording ? <span className="size-1.5 rounded-full bg-red-400" /> : null}
      {label}
    </span>
  );
}

function ScreenRecordingPane() {
  return (
    <div className="flex flex-col gap-2">
      <PaneLabel label="Screen recording" recording={false} />
      <TerminalFrame
        title="bug-report.mp4"
        contentClassName="flex flex-col gap-3 p-3"
      >
        <Desktop />
        <Timeline markers={false} />
        <ConsolePanel>
          <span className="m-auto text-zinc-600">
            No console or network history
          </span>
        </ConsolePanel>
      </TerminalFrame>
    </div>
  );
}

function NarratedRecordingPane() {
  return (
    <div className="flex flex-col gap-2">
      <PaneLabel label="Narrated Recording" recording />
      <TerminalFrame
        title="yourapp.com/checkout"
        contentClassName="flex flex-col gap-3 p-3"
      >
        <div className="@container relative aspect-[16/10] w-full overflow-hidden rounded-md bg-zinc-950">
          <CheckoutPage />
          <div className="nr-recon-veil absolute inset-0 bg-zinc-950" />
        </div>
        <Timeline markers />
        <ConsolePanel>
          <ConsoleRow className="text-zinc-500" status="200">
            GET /checkout
          </ConsoleRow>
          <ConsoleRow className="nr-recon-post text-red-300" status="500">
            POST /api/orders
          </ConsoleRow>
          <ConsoleRow className="nr-recon-type-error text-red-300">
            {"TypeError: Cannot read properties of undefined (reading 'id')"}
          </ConsoleRow>
        </ConsolePanel>
      </TerminalFrame>
    </div>
  );
}

// A whole desktop as a compressed video frame shows it: blurred, with the page
// a small part of it.
function Desktop() {
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md bg-zinc-950">
      <div className="absolute inset-0 bg-gradient-to-br from-primary via-zinc-800 to-zinc-900 blur-[1.5px] saturate-[0.7]">
        {/* Menu bar */}
        <div className="absolute inset-x-0 top-0 flex h-[5%] items-center gap-[3%] bg-black/40 px-[3%]">
          <span className="h-[40%] w-[4%] rounded-[1px] bg-zinc-400" />
          <span className="h-[40%] w-[8%] rounded-[1px] bg-zinc-500" />
          <span className="h-[40%] w-[6%] rounded-[1px] bg-zinc-600" />
          <span className="ml-auto h-[40%] w-[12%] rounded-[1px] bg-zinc-500" />
        </div>

        {/* Another application window, partly behind the browser */}
        <div className="absolute top-[14%] left-[3%] flex h-[50%] w-[32%] overflow-hidden rounded-[3px] bg-zinc-700 shadow-lg">
          <div className="flex w-[30%] flex-col gap-[8%] bg-zinc-800 p-[6%]">
            <span className="h-[5%] w-full rounded-[1px] bg-zinc-400" />
            <span className="h-[5%] w-[80%] rounded-[1px] bg-zinc-500" />
            <span className="h-[5%] w-[70%] rounded-[1px] bg-zinc-500" />
          </div>
          <div className="flex flex-1 flex-col gap-[7%] p-[7%]">
            <span className="h-[5%] w-[85%] rounded-[1px] bg-zinc-400" />
            <span className="h-[5%] w-[60%] rounded-[1px] bg-zinc-500" />
            <span className="h-[5%] w-[75%] rounded-[1px] bg-zinc-500" />
          </div>
        </div>

        <BrowserWindow />

        {/* An unrelated notification, filmed like everything else */}
        <div className="nr-recon-notify absolute top-[8%] right-[2.5%] flex h-[13%] w-[30%] items-center gap-[6%] rounded-[4px] bg-zinc-600/90 px-[3%] shadow-lg">
          <span className="aspect-square h-[55%] rounded-[3px] bg-emerald-500" />
          <div className="flex flex-1 flex-col gap-[14%]">
            <span className="h-[3px] w-[70%] rounded-[1px] bg-zinc-200" />
            <span className="h-[3px] w-full rounded-[1px] bg-zinc-400" />
          </div>
        </div>

        <Dock />
      </div>

      {/* Compression blocks over the blur */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgb(0 0 0 / 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.35) 1px, transparent 1px)",
          backgroundSize: "6px 6px",
        }}
      />
      <div className="nr-recon-veil absolute inset-0 bg-zinc-950" />
    </div>
  );
}

function BrowserWindow() {
  const contentHeight = BROWSER.width;
  const height = contentHeight / (1 - BROWSER_CHROME / 100);

  return (
    <div
      className="absolute flex flex-col overflow-hidden rounded-[3px] bg-zinc-900 shadow-xl"
      style={{
        left: `${BROWSER.left}%`,
        top: `${BROWSER.top}%`,
        width: `${BROWSER.width}%`,
        height: `${height}%`,
      }}
    >
      {/* Tab bar with other tabs open */}
      <div
        className="flex shrink-0 items-end gap-[2%] bg-zinc-800 px-[3%]"
        style={{ height: `${BROWSER_CHROME}%` }}
      >
        <span className="h-[70%] w-[22%] rounded-t-[2px] bg-zinc-900" />
        <span className="mb-[1%] h-[45%] w-[18%] rounded-[1px] bg-zinc-700" />
        <span className="mb-[1%] h-[45%] w-[18%] rounded-[1px] bg-zinc-700" />
        <span className="mb-[1%] h-[45%] w-[14%] rounded-[1px] bg-zinc-700" />
      </div>
      <div className="@container relative min-h-0 flex-1 overflow-hidden">
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{
            width: `${100 / BROWSER_SCALE}%`,
            height: `${100 / BROWSER_SCALE}%`,
            transform: `scale(${BROWSER_SCALE})`,
          }}
        >
          <CheckoutPage />
        </div>
      </div>
    </div>
  );
}

const DOCK_ICONS = [
  "bg-sky-500",
  "bg-zinc-300",
  "bg-emerald-500",
  "bg-amber-400",
  "bg-primary",
  "bg-rose-500",
  "bg-zinc-500",
  "bg-orange-400",
];

function Dock() {
  return (
    <div className="absolute bottom-[3%] left-1/2 flex h-[10%] w-[50%] -translate-x-1/2 items-center justify-center gap-[3%] rounded-[4px] bg-white/15 px-[2%]">
      {DOCK_ICONS.map((color) => (
        <span
          key={color}
          className={`aspect-square h-[70%] rounded-[3px] ${color}`}
        />
      ))}
    </div>
  );
}

// The same checkout page on both sides: sharp in the Recording, filmed and
// scaled down inside the desktop's browser window.
function CheckoutPage() {
  return (
    <div className="absolute inset-0 text-[7px] leading-none text-zinc-400 @[17rem]:text-[8px]">
      {/* Navigation */}
      <div className="absolute inset-x-0 top-0 flex h-[11%] items-center gap-[4%] border-b border-zinc-800 px-[5%]">
        <span className="h-[30%] w-[9%] rounded-[2px] bg-zinc-600" />
        <span className="h-[22%] w-[7%] rounded-[2px] bg-zinc-800" />
        <span className="h-[22%] w-[7%] rounded-[2px] bg-zinc-800" />
        <span className="ml-auto aspect-square h-[40%] rounded-full bg-zinc-700" />
      </div>

      <span className="absolute top-[18%] left-[5%] text-[10px] font-medium text-zinc-100 @[17rem]:text-[11px]">
        Checkout
      </span>

      {/* Shipping options */}
      <span className="absolute top-[33%] left-[5%] text-zinc-500">
        Shipping
      </span>
      <ShippingOption
        top={STANDARD_TOP}
        label="Standard"
        price="Free"
        selected
      />
      <ShippingOption
        top={EXPRESS_TOP}
        label="Express"
        price="$9"
        selected={false}
      />

      {/* Card number, masked in the Recording */}
      <div className="absolute top-[72%] left-[5%] flex h-[13%] w-[48%] items-center gap-[3%] rounded-[3px] border border-zinc-800 bg-zinc-900 px-[3%]">
        {Array.from({ length: 4 }, (_, i) => (
          <span key={i} className="flex gap-[2px]">
            {Array.from({ length: 4 }, (__, j) => (
              <span key={j} className="size-[3px] rounded-full bg-zinc-600" />
            ))}
          </span>
        ))}
      </div>

      <OrderSummary />
      <span
        className="nr-recon-press absolute flex items-center justify-center rounded-[3px] bg-zinc-200 font-medium whitespace-nowrap text-zinc-900"
        style={{
          left: `${PAY_BUTTON.left}%`,
          top: `${PAY_BUTTON.top}%`,
          width: `${PAY_BUTTON.width}%`,
          height: `${PAY_BUTTON.height}%`,
        }}
      >
        Place order
      </span>

      {/* The site's own toast, part of the reconstructed page */}
      <div className="nr-recon-toast absolute top-[15%] right-[4%] flex items-center gap-1 rounded-[3px] border border-red-500/30 bg-zinc-900 px-1.5 py-1 font-mono text-red-300 shadow-lg">
        <span className="size-1 shrink-0 rounded-full bg-red-400" />
        Payment failed
      </div>

      {CLICKS.map(({ x, y, at }, i) => (
        <span
          key={at}
          className={`nr-recon-ripple-${i} absolute mt-[3px] ml-[3px] size-5 rounded-full border-2 border-zinc-300/80`}
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      ))}

      <MousePointer2Icon className="nr-recon-cursor absolute size-4 fill-zinc-100 text-zinc-900" />
    </div>
  );
}

type ShippingOptionProps = {
  top: number;
  label: string;
  price: string;
  selected: boolean;
};

function ShippingOption({ top, label, price, selected }: ShippingOptionProps) {
  return (
    <div
      className="absolute flex items-center gap-[4%] rounded-[3px] border border-zinc-800 px-[3%]"
      style={{
        left: `${SHIPPING_OPTION.left}%`,
        top: `${top}%`,
        width: `${SHIPPING_OPTION.width}%`,
        height: `${SHIPPING_OPTION.height}%`,
      }}
    >
      <span className="relative flex aspect-square h-[45%] items-center justify-center rounded-full border border-zinc-600">
        {/* The Standard dot fades out as Express is selected */}
        <span
          className={`absolute inset-[22%] rounded-full bg-zinc-200 ${selected ? "nr-recon-standard" : "nr-recon-express"}`}
        />
      </span>
      <span className="text-zinc-300">{label}</span>
      <span className="ml-auto">{price}</span>
    </div>
  );
}

function OrderSummary() {
  return (
    <div className="absolute top-[33%] right-[5%] bottom-[10%] left-[60%] rounded-[3px] border border-zinc-800 bg-zinc-900/60">
      <div className="flex flex-col gap-[3px] p-[7%] @[17rem]:gap-1">
        <span className="text-zinc-500">Order summary</span>
        <SummaryLine label="Subtotal" amount="$49" />
        <SummaryLine label="Shipping" amount="$9" />
        <span className="h-px bg-zinc-800" />
        <SummaryLine label="Total" amount="$58" />
      </div>
    </div>
  );
}

type SummaryLineProps = {
  label: string;
  amount: string;
};

function SummaryLine({ label, amount }: SummaryLineProps) {
  return (
    <span className="flex justify-between">
      <span>{label}</span>
      <span className="text-zinc-300 tabular-nums">{amount}</span>
    </span>
  );
}

type TimelineProps = {
  markers: boolean;
};

function Timeline({ markers }: TimelineProps) {
  return (
    <div className="flex h-3 items-center gap-2 px-1 font-mono text-[9px] leading-3 text-zinc-500">
      <PlayIcon className="size-2.5 shrink-0 fill-zinc-400 text-zinc-400" />
      <div className="relative h-3 min-w-0 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-zinc-800" />
        <span className="nr-recon-progress absolute top-1/2 left-0 h-0.5 -translate-y-1/2 rounded-full bg-zinc-600" />
        {markers
          ? MARKERS.map(({ key, at, error }) => (
              <Marker key={key} id={key} at={at} error={error} />
            ))
          : null}
        <span className="nr-recon-playhead absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100" />
      </div>
      <span className="shrink-0 tabular-nums">1:24</span>
    </div>
  );
}

type MarkerProps = {
  id: string;
  at: number;
  error: boolean;
};

// A dim tick that lights up once the playhead reaches it.
function Marker({ id, at, error }: MarkerProps) {
  const position = { left: `${at}%` };
  return (
    <>
      <span
        className={`absolute top-1/2 h-2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${error ? "bg-red-400/30" : "bg-zinc-600"}`}
        style={position}
      />
      <span
        className={`nr-recon-marker-${id} absolute top-1/2 h-2.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${error ? "bg-red-400 shadow-[0_0_6px_rgb(248_113_113/0.8)]" : "bg-zinc-200"}`}
        style={position}
      />
    </>
  );
}

type ConsolePanelProps = {
  children: ReactNode;
};

function ConsolePanel({ children }: ConsolePanelProps) {
  return (
    <div className="flex h-[52px] flex-col justify-center gap-1 overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 px-2 font-mono text-[9px] leading-3">
      {children}
    </div>
  );
}

type ConsoleRowProps = {
  className: string;
  status?: string;
  children: ReactNode;
};

function ConsoleRow({ className, status, children }: ConsoleRowProps) {
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${className}`}>
      <span className="min-w-0 truncate">{children}</span>
      {status ? <span className="ml-auto shrink-0">{status}</span> : null}
    </span>
  );
}
