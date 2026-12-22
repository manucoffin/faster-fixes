"use client";

import {
  redactUmamiPayload,
  type UmamiPayload,
} from "@/utils/analytics/redact-umami-payload";
import { useConsentManager } from "@c15t/nextjs";
import Script from "next/script";
import { useEffect } from "react";

declare global {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- typing a property of `window` needs declaration merging
  interface Window {
    umamiBeforeSend?: (type: string, payload: UmamiPayload) => unknown;
  }
}

type UmamiAnalyticsProps = {
  scriptUrl: string;
  websiteId: string;
};

export function UmamiAnalytics({ scriptUrl, websiteId }: UmamiAnalyticsProps) {
  const { has } = useConsentManager();
  const hasConsent = has("measurement");

  // The script stays on the page once loaded, so withdrawn consent is applied to each send.
  useEffect(() => {
    window.umamiBeforeSend = (_type, payload) =>
      hasConsent && redactUmamiPayload(payload, window.location.origin);
  }, [hasConsent]);

  if (!hasConsent) {
    return null;
  }

  return (
    <Script
      src={scriptUrl}
      data-website-id={websiteId}
      data-before-send="umamiBeforeSend"
    />
  );
}
