// The browser's own OS detection in the core package tests `Linux` before
// `Android` and `Mac OS` before `iPhone`, so it cannot serve this check.
const MOBILE_SYSTEMS = /Android|iPhone|iPad|iPod/;

/**
 * Whether the narrated Recording is withheld from this device: phones and
 * tablets, by operating system only, never by pointer or viewport. An iPad in
 * desktop mode reports `Macintosh` and gives itself away by its touch points.
 */
export function isExcludedDevice(userAgent: string, maxTouchPoints: number) {
  if (MOBILE_SYSTEMS.test(userAgent)) return true;
  return userAgent.includes("Macintosh") && maxTouchPoints > 1;
}
