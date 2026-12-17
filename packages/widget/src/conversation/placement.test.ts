import { describe, expect, it } from "vitest";

import { placePanel } from "./placement.js";

const viewport = { width: 1280, height: 800 };
// A toolbar of 48 by 48 px, 20 px from the edges it is anchored to.
const bottomRight = { top: 732, bottom: 780, left: 1212, right: 1260 };
const bottomLeft = { top: 732, bottom: 780, left: 20, right: 68 };
const topRight = { top: 20, bottom: 68, left: 1212, right: 1260 };
const middleRight = { top: 376, bottom: 424, left: 1212, right: 1260 };
const middleLeft = { top: 376, bottom: 424, left: 20, right: 68 };

describe("placePanel", () => {
  it("runs from the top margin down to a bottom-right toolbar, on the right edge", () => {
    expect(placePanel("bottom-right", bottomRight, viewport)).toEqual({
      side: "right",
      inset: 20,
      top: 20,
      bottom: 80,
    });
  });

  it("docks on the left edge for a bottom-left toolbar", () => {
    expect(placePanel("bottom-left", bottomLeft, viewport)).toEqual({
      side: "left",
      inset: 20,
      top: 20,
      bottom: 80,
    });
  });

  it("runs from a top toolbar down to the bottom margin", () => {
    expect(placePanel("top-right", topRight, viewport)).toEqual({
      side: "right",
      inset: 20,
      top: 80,
      bottom: 20,
    });
  });

  it("takes the full height beside a middle toolbar, on its inner side", () => {
    expect(placePanel("middle-right", middleRight, viewport)).toEqual({
      side: "right",
      inset: 80,
      top: 20,
      bottom: 20,
    });
    expect(placePanel("middle-left", middleLeft, viewport)).toMatchObject({
      side: "left",
      inset: 80,
    });
  });

  it("follows a toolbar grown taller, as when it shows its controls", () => {
    expect(
      placePanel("bottom-right", { ...bottomRight, top: 600 }, viewport),
    ).toMatchObject({ bottom: 212 });
  });
});
