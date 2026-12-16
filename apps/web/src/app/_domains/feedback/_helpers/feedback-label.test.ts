import { describe, expect, it } from "vitest";

import {
  canDeleteLabel,
  LABEL_COLORS,
  LabelNameSchema,
  normalizeLabelName,
  pickDefaultLabelColor,
  toLabelNameKey,
} from "./feedback-label";

describe("the name of a Label", () => {
  it("is trimmed with its inner spaces collapsed, its case kept", () => {
    expect(normalizeLabelName("  Needs   copy\t review ")).toBe(
      "Needs copy review",
    );
  });

  it("makes names that differ by case or spaces the same Label", () => {
    expect(toLabelNameKey(" Bug ")).toBe(toLabelNameKey("bug"));
    expect(toLabelNameKey("Copy  change")).toBe(toLabelNameKey("copy change"));
    expect(toLabelNameKey("Bug")).not.toBe(toLabelNameKey("Bugs"));
  });

  it("accepts 1 to 50 characters once normalized", () => {
    expect(LabelNameSchema.parse("  Checkout ")).toBe("Checkout");
    expect(LabelNameSchema.safeParse("x".repeat(50)).success).toBe(true);
    expect(LabelNameSchema.safeParse("x".repeat(51)).success).toBe(false);
    expect(LabelNameSchema.safeParse("   ").success).toBe(false);
  });
});

describe("the colour of a new Label", () => {
  it("is the first of the palette for an Organization with no Label", () => {
    expect(pickDefaultLabelColor([])).toBe("red");
  });

  it("is the one the Organization uses least", () => {
    const allButTeal = LABEL_COLORS.filter((color) => color !== "teal");
    expect(pickDefaultLabelColor(allButTeal)).toBe("teal");
  });

  it("is the first of the palette on a tie", () => {
    expect(pickDefaultLabelColor(["red", "orange", "red"])).toBe("yellow");
    expect(pickDefaultLabelColor([...LABEL_COLORS, "red"])).toBe("orange");
  });
});

describe("who deletes a Label", () => {
  it("is an owner or an admin, never a plain member", () => {
    expect(canDeleteLabel("owner")).toBe(true);
    expect(canDeleteLabel("admin")).toBe(true);
    expect(canDeleteLabel("member")).toBe(false);
  });
});
