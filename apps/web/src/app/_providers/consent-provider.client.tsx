"use client";

import type { ConsentRootProps } from "@c15t/nextjs";
import { ConsentBanner, ConsentDialog, ConsentRoot, local } from "@c15t/nextjs";
import type { ReactNode } from "react";

// Built once: ConsentRoot reads its options when it mounts and warns when they change.
const consentOptions = {
  // Local mode has no backend and no geolocation, so every visitor gets the strict opt-in
  // policy for an unknown location. The acknowledgement records that keeping the choice in
  // the browser only is deliberate, and silences the development warning about it.
  mode: local({ acknowledgeNoRecords: true }),
  consentCategories: ["necessary", "marketing", "measurement"],
  i18n: {
    locale: "en",
    messages: {
      en: {
        common: {
          acceptAll: "Accept all",
          rejectAll: "Reject all",
          customize: "Customize",
          save: "Save",
        },
        cookieBanner: {
          title: "Cookie management",
          description:
            "We use cookies to improve your experience on our site, analyze traffic, and personalize content. You can accept all cookies, reject them, or customize your preferences.",
        },
        consentManagerDialog: {
          title: "Privacy settings",
          description:
            "Manage your cookie and privacy preferences. You can change these settings at any time.",
        },
        consentTypes: {
          necessary: {
            title: "Necessary cookies",
            description:
              "These cookies are essential for the website to function and cannot be disabled. They are usually set in response to actions you take that constitute a request for services.",
          },
          marketing: {
            title: "Marketing cookies",
            description:
              "These cookies allow us to personalize advertising and measure the effectiveness of our marketing campaigns. They may be set by our advertising partners.",
          },
          measurement: {
            title: "Analytics cookies",
            description:
              "These cookies help us analyze website usage, understand how visitors interact with our site, and improve our services.",
          },
        },
      },
    },
  },
} satisfies ConsentRootProps["options"];

type ConsentProviderProps = {
  children: ReactNode;
};

export function ConsentProvider({ children }: ConsentProviderProps) {
  return (
    <ConsentRoot options={consentOptions}>
      <ConsentBanner hideBranding />
      <ConsentDialog />

      {children}
    </ConsentRoot>
  );
}
