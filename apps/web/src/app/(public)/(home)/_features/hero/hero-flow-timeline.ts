export const PINS = [
  { x: 14, y: 42, message: "Button too small", file: "header.tsx" },
  { x: 50, y: 84, message: "Wrong padding", file: "button.tsx" },
] as const;

// Timeline (ms). One full loop = 12000.
// Act 1 (annotate) 0–6.6s · Act 2 (prompt) 6.6–7.8s · Act 3 (agent session) 7.8–12s
export const T = {
  toPin1: 500,
  pin1Click: 700,
  bubble1Start: 1000,
  bubble1End: 1810,
  bubble1Fade: 3000,
  toPin2: 3300,
  pin2Click: 4000,
  bubble2Start: 4200,
  bubble2End: 4785,
  bubble2Fade: 6000,
  exit: 6600,
  promptStart: 6800,
  promptEnd: 7600,
  submit: 7800,
  list: 8100,
  listDone: 8600,
  edit1: 9000,
  edit1Done: 9400,
  status1: 9500,
  fix1: 9900,
  bubble1Resolved: 10700,
  edit2: 10100,
  edit2Done: 10500,
  status2: 10600,
  fix2: 11000,
  bubble2Resolved: 11800,
  loop: 12000,
};

// The frame reduced-motion users see: everything resolved, no bubble left.
export const FINAL_FRAME = T.loop - 1;

export function typedSubstring(
  text: string,
  startMs: number,
  endMs: number,
  elapsed: number,
) {
  if (elapsed < startMs) return "";
  if (elapsed >= endMs) return text;
  const pct = (elapsed - startMs) / (endMs - startMs);
  return text.slice(0, Math.ceil(text.length * pct));
}

type Point = { x: number; y: number };

export function lerp(a: Point, b: Point, p: number) {
  const e = 1 - Math.pow(1 - Math.min(Math.max(p, 0), 1), 2); // easeOut
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
}
