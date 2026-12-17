import { describe, expect, it } from "vitest";

import {
  checkOpenOriginsCeiling,
  OpenOriginsCeilingReachedError,
  OpenOriginsFeatureUnavailableError,
} from "./open-origins-plan";

const check =
  (stored: string[], next: string[], ceiling: number | null) => () =>
    checkOpenOriginsCeiling({ stored, next, ceiling });

describe("checkOpenOriginsCeiling", () => {
  it("refuses an added entry on a Plan without Open origins", () => {
    expect(check([], ["a.com"], 0)).toThrow(OpenOriginsFeatureUnavailableError);
  });

  it("lets a Plan without Open origins remove and reorder stored ones", () => {
    expect(check(["a.com", "b.com"], ["b.com"], 0)).not.toThrow();
    expect(check(["a.com", "b.com"], ["b.com", "a.com"], 0)).not.toThrow();
    expect(check(["a.com"], [], 0)).not.toThrow();
  });

  it("refuses a list that adds an entry past the ceiling, with what is held", () => {
    const refused = check(["a.com"], ["a.com", "b.com", "c.com", "d.com"], 3);
    expect(refused).toThrow(OpenOriginsCeilingReachedError);
    expect(refused).toThrow(
      expect.objectContaining({ limit: 3, current: 1 }) as Error,
    );
  });

  it("swaps an entry only within the ceiling", () => {
    expect(
      check(["a.com", "b.com", "c.com"], ["a.com", "b.com", "d.com"], 3),
    ).not.toThrow();
    expect(
      check(
        ["a.com", "b.com", "c.com", "d.com"],
        ["a.com", "b.com", "c.com", "e.com"],
        3,
      ),
    ).toThrow(OpenOriginsCeilingReachedError);
  });

  it("keeps a list above the ceiling that adds nothing", () => {
    expect(
      check(
        ["a.com", "b.com", "c.com", "d.com"],
        ["a.com", "b.com", "c.com", "d.com"],
        3,
      ),
    ).not.toThrow();
  });

  it("refuses no list without a ceiling", () => {
    const many = Array.from({ length: 50 }, (_, index) => `s${index}.com`);
    expect(check([], many, null)).not.toThrow();
  });
});
