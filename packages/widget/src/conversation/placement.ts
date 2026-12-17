import type { WidgetPosition } from "@fasterfixes/core";

/** Where the panel sits, in pixels of the layout viewport fixed elements use. */
export type PanelPlacement = {
  side: "left" | "right";
  /** From the screen edge the Widget is anchored to. */
  inset: number;
  width: number;
  top: number;
  height: number;
};

type ToolbarBox = Pick<DOMRect, "top" | "bottom" | "left" | "right">;

export type PanelViewport = {
  /** The layout viewport's width. */
  width: number;
  /**
   * The visible part of the page, which the on-screen keyboard shrinks:
   * its offset from the layout viewport's top, and its height.
   */
  visibleTop: number;
  visibleHeight: number;
};

// The Widget's own distance from the screen edge, see `position.ts`.
const PANEL_MARGIN = 20;
// Between the panel and the toolbar it docks against.
const PANEL_GAP = 12;
const PANEL_WIDTH = 380;
// Under it, the panel takes the width of the screen.
const NARROW_SCREEN = 640;

/**
 * Docks the panel on the screen edge the Widget is anchored to. With a bottom
 * position it runs from the top margin down to the toolbar, with a top
 * position from the toolbar down to the bottom margin, and with a middle
 * position it takes the full height beside the toolbar, on its inner side.
 *
 * Under 640 px it takes the width of the screen minus the margins; with a
 * middle position it then covers the toolbar. Its height stays within the
 * visible part of the page, so the reply field sits above the keyboard.
 */
export function placePanel(
  position: WidgetPosition,
  toolbar: ToolbarBox,
  viewport: PanelViewport,
): PanelPlacement {
  const side = position.endsWith("right") ? "right" : "left";
  const narrow = viewport.width < NARROW_SCREEN;
  let top = viewport.visibleTop + PANEL_MARGIN;
  let bottom = viewport.visibleTop + viewport.visibleHeight - PANEL_MARGIN;
  let inset = PANEL_MARGIN;

  if (position.startsWith("bottom")) {
    // A toolbar the keyboard hides leaves the visible bottom as the limit.
    bottom = Math.min(bottom, toolbar.top - PANEL_GAP);
  } else if (position.startsWith("top")) {
    top = Math.max(top, toolbar.bottom + PANEL_GAP);
  } else if (!narrow) {
    inset =
      side === "right"
        ? viewport.width - toolbar.left + PANEL_GAP
        : toolbar.right + PANEL_GAP;
  }

  return {
    side,
    inset,
    width: narrow ? viewport.width - 2 * PANEL_MARGIN : PANEL_WIDTH,
    top,
    height: Math.max(0, bottom - top),
  };
}
