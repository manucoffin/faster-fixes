import { describe, expect, it } from "vitest";

import { placePanel } from "./placement.js";

const wide = { width: 1280, visibleTop: 0, visibleHeight: 800 };
// A toolbar of 48 by 48 px, 20 px from the edges it is anchored to.
const bottomRight = { top: 732, bottom: 780, left: 1212, right: 1260 };
const bottomLeft = { top: 732, bottom: 780, left: 20, right: 68 };
const topRight = { top: 20, bottom: 68, left: 1212, right: 1260 };
const topLeft = { top: 20, bottom: 68, left: 20, right: 68 };
const middleRight = { top: 376, bottom: 424, left: 1212, right: 1260 };
const middleLeft = { top: 376, bottom: 424, left: 20, right: 68 };

// A phone of 390 by 844 px, its toolbar 48 px square.
const phone = { width: 390, visibleTop: 0, visibleHeight: 844 };
const phoneBottomRight = { top: 776, bottom: 824, left: 322, right: 370 };
const phoneTopLeft = { top: 20, bottom: 68, left: 20, right: 68 };
const phoneMiddleRight = { top: 398, bottom: 446, left: 322, right: 370 };

describe("placePanel on a wide screen", () => {
  it("runs from the top margin down to a bottom-right toolbar, on the right edge", () => {
    expect(placePanel("bottom-right", bottomRight, wide)).toEqual({
      side: "right",
      inset: 20,
      width: 380,
      top: 20,
      height: 700,
    });
  });

  it("docks on the left edge for a bottom-left toolbar", () => {
    expect(placePanel("bottom-left", bottomLeft, wide)).toEqual({
      side: "left",
      inset: 20,
      width: 380,
      top: 20,
      height: 700,
    });
  });

  it("runs from a top toolbar down to the bottom margin, on either edge", () => {
    expect(placePanel("top-right", topRight, wide)).toEqual({
      side: "right",
      inset: 20,
      width: 380,
      top: 80,
      height: 700,
    });
    expect(placePanel("top-left", topLeft, wide)).toMatchObject({
      side: "left",
      top: 80,
      height: 700,
    });
  });

  it("takes the full height beside a middle toolbar, on its inner side", () => {
    expect(placePanel("middle-right", middleRight, wide)).toEqual({
      side: "right",
      inset: 80,
      width: 380,
      top: 20,
      height: 760,
    });
    expect(placePanel("middle-left", middleLeft, wide)).toMatchObject({
      side: "left",
      inset: 80,
    });
  });

  it("follows a toolbar grown taller, as when it shows its controls", () => {
    expect(
      placePanel("bottom-right", { ...bottomRight, top: 600 }, wide),
    ).toMatchObject({ top: 20, height: 568 });
  });

  it("keeps the wide placement at exactly 640 px", () => {
    expect(
      placePanel("bottom-right", bottomRight, { ...wide, width: 640 }),
    ).toMatchObject({ width: 380 });
  });
});

describe("placePanel under 640 px", () => {
  it("takes the width of the screen minus the margins, above a bottom toolbar", () => {
    expect(placePanel("bottom-right", phoneBottomRight, phone)).toEqual({
      side: "right",
      inset: 20,
      width: 350,
      top: 20,
      height: 744,
    });
  });

  it("runs from a top toolbar down to the bottom margin", () => {
    expect(placePanel("top-left", phoneTopLeft, phone)).toEqual({
      side: "left",
      inset: 20,
      width: 350,
      top: 80,
      height: 744,
    });
  });

  it("covers a middle toolbar, taking the full height", () => {
    expect(placePanel("middle-right", phoneMiddleRight, phone)).toEqual({
      side: "right",
      inset: 20,
      width: 350,
      top: 20,
      height: 804,
    });
  });

  it("follows a device turned to landscape", () => {
    const landscape = { width: 844, visibleTop: 0, visibleHeight: 390 };
    expect(
      placePanel(
        "bottom-right",
        { top: 322, bottom: 370, left: 776, right: 824 },
        landscape,
      ),
    ).toEqual({ side: "right", inset: 20, width: 380, top: 20, height: 290 });
  });
});

describe("placePanel with the on-screen keyboard open", () => {
  // The keyboard leaves 400 px visible, the page scrolled 100 px under it.
  const keyboard = { width: 390, visibleTop: 100, visibleHeight: 400 };

  it("ends above the keyboard when it hides a bottom toolbar", () => {
    expect(placePanel("bottom-right", phoneBottomRight, keyboard)).toEqual({
      side: "right",
      inset: 20,
      width: 350,
      top: 120,
      height: 360,
    });
  });

  it("ends above the keyboard with a top toolbar scrolled out of sight", () => {
    expect(placePanel("top-left", phoneTopLeft, keyboard)).toMatchObject({
      top: 120,
      height: 360,
    });
  });

  it("stays within the visible part with a middle toolbar", () => {
    expect(
      placePanel("middle-right", phoneMiddleRight, keyboard),
    ).toMatchObject({ top: 120, height: 360 });
  });

  it("never takes a negative height", () => {
    expect(
      placePanel("top-left", phoneTopLeft, {
        ...keyboard,
        visibleTop: 0,
        visibleHeight: 90,
      }),
    ).toMatchObject({ height: 0 });
  });
});
