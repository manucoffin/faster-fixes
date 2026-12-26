import { describe, expect, it } from "vitest";

import { isStorageKeyUnder } from "./storage-key";

const PREFIX = "user-avatars/user_1/";

describe("isStorageKeyUnder", () => {
  it("accepts an object below the prefix", () => {
    expect(isStorageKeyUnder(`${PREFIX}1700000000000.png`, PREFIX)).toBe(true);
  });

  it.each([
    "feedback-screenshots/project_1/shot.png",
    "user-avatars/user_10/1700000000000.png",
    PREFIX,
  ])("refuses %s, which is not an object below the prefix", (key) => {
    expect(isStorageKeyUnder(key, PREFIX)).toBe(false);
  });

  it.each([
    "../../feedback-screenshots/shot.png",
    "%2e%2e/%2e%2e/feedback-screenshots/shot.png",
    "..\\..\\feedback-screenshots\\shot.png",
    ".\t./shot.png",
    "?list-type=2&x=.png",
    "a//shot.png",
  ])("refuses %j, which a URL resolves elsewhere", (rest) => {
    expect(isStorageKeyUnder(`${PREFIX}${rest}`, PREFIX)).toBe(false);
  });
});
