import type { LayoutParams } from "@/types/next";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Feedback",
  // The pages are keyed by a private Feedback link, opened from an email.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Public pages reached through a Feedback link, outside the authenticated
// layout and with no session required.
export default function FeedbackLinkLayout({ children }: LayoutParams) {
  return (
    <div className="flex min-h-screen flex-col bg-background px-4 text-foreground">
      {children}
    </div>
  );
}
