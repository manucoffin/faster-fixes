import type { LabelColor } from "../_helpers/feedback-label";

// The rendering of each colour of the Label palette, from the `--label-*`
// theme tokens, which keep the text readable in both themes. Written out in
// full so Tailwind finds every class.
const LABEL_COLOR_APPEARANCE: Record<
  LabelColor,
  { name: string; dotClassName: string; pillClassName: string }
> = {
  red: {
    name: "Red",
    dotClassName: "bg-label-red",
    pillClassName: "bg-label-red/15 text-label-red-foreground",
  },
  orange: {
    name: "Orange",
    dotClassName: "bg-label-orange",
    pillClassName: "bg-label-orange/15 text-label-orange-foreground",
  },
  yellow: {
    name: "Yellow",
    dotClassName: "bg-label-yellow",
    pillClassName: "bg-label-yellow/15 text-label-yellow-foreground",
  },
  green: {
    name: "Green",
    dotClassName: "bg-label-green",
    pillClassName: "bg-label-green/15 text-label-green-foreground",
  },
  teal: {
    name: "Teal",
    dotClassName: "bg-label-teal",
    pillClassName: "bg-label-teal/15 text-label-teal-foreground",
  },
  blue: {
    name: "Blue",
    dotClassName: "bg-label-blue",
    pillClassName: "bg-label-blue/15 text-label-blue-foreground",
  },
  indigo: {
    name: "Indigo",
    dotClassName: "bg-label-indigo",
    pillClassName: "bg-label-indigo/15 text-label-indigo-foreground",
  },
  purple: {
    name: "Purple",
    dotClassName: "bg-label-purple",
    pillClassName: "bg-label-purple/15 text-label-purple-foreground",
  },
  pink: {
    name: "Pink",
    dotClassName: "bg-label-pink",
    pillClassName: "bg-label-pink/15 text-label-pink-foreground",
  },
  gray: {
    name: "Gray",
    dotClassName: "bg-label-gray",
    pillClassName: "bg-label-gray/15 text-label-gray-foreground",
  },
};

/** How a Label colour renders; an unknown stored value renders as gray. */
export function getLabelColorAppearance(color: string) {
  // Widened so a value outside the palette reads as `undefined`.
  const byColor: Partial<
    Record<string, (typeof LABEL_COLOR_APPEARANCE)[LabelColor]>
  > = LABEL_COLOR_APPEARANCE;
  return byColor[color] ?? LABEL_COLOR_APPEARANCE.gray;
}
