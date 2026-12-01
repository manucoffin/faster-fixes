import { describe, expect, it } from "vitest";
import { getFirstSentence } from "./get-first-sentence";

function sentences(...texts: string[]) {
  return texts.map((text) => ({ text }));
}

describe("getFirstSentence", () => {
  it.each([
    [
      "a full stop",
      "The button is cut. It was fine yesterday.",
      "The button is cut.",
    ],
    ["a question mark", "Why is it blue? It should be red.", "Why is it blue?"],
    ["an exclamation mark", "It broke again! Look here.", "It broke again!"],
    ["three dots", "So... the menu is gone.", "So..."],
    ["an ellipsis character", "So… the menu is gone.", "So…"],
    ["a mark at the very end", "The price is wrong.", "The price is wrong."],
  ])("cuts at %s", (_case, text, expected) => {
    expect(getFirstSentence(sentences(text))).toBe(expected);
  });

  it("does not cut at a mark followed by something other than a space", () => {
    expect(
      getFirstSentence(sentences("It took 3.5 s to load. Too slow.")),
    ).toBe("It took 3.5 s to load.");
    expect(getFirstSentence(sentences("Really?! That is odd."))).toBe(
      "Really?!",
    );
  });

  it("returns the whole first segment when it has no sentence end", () => {
    expect(
      getFirstSentence(sentences("the header overlaps the logo", "Then this.")),
    ).toBe("the header overlaps the logo");
  });

  it("reads the first segment only", () => {
    expect(getFirstSentence(sentences("First one.", "Second one."))).toBe(
      "First one.",
    );
  });

  it("removes surrounding whitespace", () => {
    expect(getFirstSentence(sentences("  \n Hello there.  Next."))).toBe(
      "Hello there.",
    );
    expect(getFirstSentence(sentences("  no end here  "))).toBe("no end here");
  });

  it("skips a blank segment", () => {
    expect(getFirstSentence(sentences("   ", "Here it is."))).toBe(
      "Here it is.",
    );
  });

  it("returns an empty string with no sentence", () => {
    expect(getFirstSentence([])).toBe("");
  });

  // Accepted for a first version: abbreviations are not handled.
  it("cuts after an abbreviation", () => {
    expect(getFirstSentence(sentences("e.g. the button is cut."))).toBe("e.g.");
  });
});
