import type { WidgetPosition } from "@fasterfixes/core";

/** Where the panel sits, in pixels from the viewport's edges. */
export type PanelPlacement = {
  side: "left" | "right";
  /** From the screen edge the Widget is anchored to. */
  inset: number;
  top: number;
  bottom: number;
};

type ToolbarBox = Pick<DOMRect, "top" | "bottom" | "left" | "right">;
type Viewport = { width: number; height: number };

// The Widget's own distance from the screen edge, see `position.ts`.
const PANEL_MARGIN = 20;
// Between the panel and the toolbar it docks against.
const PANEL_GAP = 12;

/**
 * Docks the panel on the screen edge the Widget is anchored to, never over
 * the toolbar. With a bottom position it runs from the top margin down to the
 * toolbar, with a top position from the toolbar down to the bottom margin,
 * and with a middle position it takes the full height beside the toolbar, on
 * its inner side.
 */
export function placePanel(
  position: WidgetPosition,
  toolbar: ToolbarBox,
  viewport: Viewport,
): PanelPlacement {
  const side = position.endsWith("right") ? "right" : "left";
  const placement = {
    side,
    inset: PANEL_MARGIN,
    top: PANEL_MARGIN,
    bottom: PANEL_MARGIN,
  } satisfies PanelPlacement;
  if (position.startsWith("bottom")) {
    return { ...placement, bottom: viewport.height - toolbar.top + PANEL_GAP };
  }
  if (position.startsWith("top")) {
    return { ...placement, top: toolbar.bottom + PANEL_GAP };
  }
  return {
    ...placement,
    inset:
      side === "right"
        ? viewport.width - toolbar.left + PANEL_GAP
        : toolbar.right + PANEL_GAP,
  };
}
