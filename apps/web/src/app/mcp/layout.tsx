import type { LayoutParams } from "@/types/next";
import type { Metadata } from "next";

// Outside the dashboard's layout, so an unfinished onboarding does not stop a
// connection. Framing is refused in `next.config.mjs`.
export const metadata: Metadata = {
  title: "Connect a client",
  robots: { index: false, follow: false },
};

export default function McpLayout({ children }: LayoutParams) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
