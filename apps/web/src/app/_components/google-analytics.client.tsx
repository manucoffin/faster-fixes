"use client";

import { useConsentManager } from "@c15t/nextjs";
import { GoogleAnalytics as NextGoogleAnalytics } from "@next/third-parties/google";

// Read from the environment so forks and self-hosted instances never report to the official property.
const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

export function GoogleAnalytics() {
  const { has } = useConsentManager();

  // gtag.js sets cookies, so it loads only once the visitor accepts analytics cookies.
  if (!measurementId || !has("measurement")) {
    return null;
  }

  return <NextGoogleAnalytics gaId={measurementId} />;
}
