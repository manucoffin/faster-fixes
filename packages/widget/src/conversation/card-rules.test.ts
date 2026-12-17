import { describe, expect, it } from "vitest";

import { canSaveDescription, escapeFromCard } from "./card-rules.js";

describe("canSaveDescription", () => {
  it("enables Save for a Description with text", () => {
    expect(canSaveDescription("The button is cut off", false, false)).toBe(
      true,
    );
  });

  it("disables Save for an empty or blank Description", () => {
    expect(canSaveDescription("", false, false)).toBe(false);
    expect(canSaveDescription("  \n ", false, false)).toBe(false);
  });

  it("lets a narrated Recording's note be emptied", () => {
    expect(canSaveDescription("", true, false)).toBe(true);
  });

  it("disables Save while the edit is being sent", () => {
    expect(canSaveDescription("The button is cut off", false, true)).toBe(
      false,
    );
    expect(canSaveDescription("", true, true)).toBe(false);
  });
});

describe("escapeFromCard", () => {
  it("closes the panel from the card's reading form", () => {
    expect(escapeFromCard("view", false)).toBe("close");
  });

  it("leaves the edit or the confirmation first", () => {
    expect(escapeFromCard("edit", false)).toBe("leave");
    expect(escapeFromCard("confirm-delete", false)).toBe("leave");
  });

  it("does nothing while a save or a deletion is under way", () => {
    expect(escapeFromCard("edit", true)).toBe("nothing");
    expect(escapeFromCard("confirm-delete", true)).toBe("nothing");
  });
});
