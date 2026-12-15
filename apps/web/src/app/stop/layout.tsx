import type { LayoutParams } from "@/types/next";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stop emails",
  // Keyed by a private Stop link, opened from an email.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// The public page of a Stop link, outside the authenticated layout and with
// no session required.
export default function StopLinkLayout({ children }: LayoutParams) {
  return (
    <div className="flex min-h-screen flex-col bg-background px-4 text-foreground">
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center pb-16">
        {children}
      </main>
    </div>
  );
}
