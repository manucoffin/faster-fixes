import { describe, expect, it } from "vitest";

import { isExcludedDevice } from "./narrated-device.js";

const USER_AGENTS = {
  chromeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edgeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  firefoxLinux:
    "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  safariMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidTablet:
    "Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  iPhone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iPad: "Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1",
  iPod: "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1",
} as const;

describe("isExcludedDevice", () => {
  it.each([
    ["Chrome on Windows", USER_AGENTS.chromeWindows, 0],
    ["Edge on Windows", USER_AGENTS.edgeWindows, 0],
    ["Firefox on Linux", USER_AGENTS.firefoxLinux, 0],
    ["Safari on a Mac", USER_AGENTS.safariMac, 0],
    // A touch laptop is a desktop: no exclusion by pointer type.
    ["Chrome on a Windows touch laptop", USER_AGENTS.chromeWindows, 10],
    ["Firefox on a Linux touch laptop", USER_AGENTS.firefoxLinux, 5],
  ])("offers it on %s", (_, userAgent, maxTouchPoints) => {
    expect(isExcludedDevice(userAgent, maxTouchPoints)).toBe(false);
  });

  it.each([
    ["an Android phone", USER_AGENTS.chromeAndroid, 5],
    ["an Android tablet", USER_AGENTS.androidTablet, 10],
    ["an iPhone", USER_AGENTS.iPhone, 5],
    ["an iPad", USER_AGENTS.iPad, 5],
    ["an iPod", USER_AGENTS.iPod, 5],
    // Reported without touch points, the user agent still settles it.
    ["an iPhone reporting no touch", USER_AGENTS.iPhone, 0],
    ["an iPad in desktop mode", USER_AGENTS.safariMac, 5],
  ])("withholds it on %s", (_, userAgent, maxTouchPoints) => {
    expect(isExcludedDevice(userAgent, maxTouchPoints)).toBe(true);
  });

  it("offers it on a Mac reporting a single touch point", () => {
    expect(isExcludedDevice(USER_AGENTS.safariMac, 1)).toBe(false);
  });
});
