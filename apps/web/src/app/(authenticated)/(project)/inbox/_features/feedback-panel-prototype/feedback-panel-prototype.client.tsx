"use client";

// PROTOTYPE, throwaway: four variants of the Feedback detail view with the
// conversation (Replies and Internal notes), Attachments, the triage fields
// and the Activity, switchable with `?variant=A|B|C|D` on the inbox route.
// Everything new is stubbed in memory; nothing is saved.

import {
  PrototypeSwitcher,
  usePrototypeVariant,
} from "@/app/_components/prototype-switcher.client";
import {
  setChannel,
  setIsSeeded,
  useProtoState,
  type ReviewerChannel,
} from "./prototype-store";
import type { PrototypeVariantProps } from "./use-prototype-feedback";
import { VariantA } from "./variant-a.client";
import { VariantB } from "./variant-b.client";
import { VariantC } from "./variant-c.client";
import { VariantD } from "./variant-d.client";

const VARIANTS = [
  { key: "A", name: "One timeline" },
  { key: "B", name: "Two channels in tabs" },
  { key: "C", name: "Conversation beside the Feedback" },
  { key: "D", name: "Three columns, chat" },
] as const;

const CHANNELS: Record<ReviewerChannel, string> = {
  email: "Reviewer has an email",
  no_address: "Reviewer has no email",
  stopped: "Reviewer used the Stop link",
  project_off: "Reply emails off for the Project",
  no_channel: "Imported Feedback, no channel",
};

type FeedbackPanelPrototypeProps = Omit<PrototypeVariantProps, "chrome">;

export function FeedbackPanelPrototype({
  feedback,
  open,
  onOpenChange,
}: FeedbackPanelPrototypeProps) {
  const variant = usePrototypeVariant("A");
  const chrome = (
    <>
      <PrototypeSwitcher
        variants={VARIANTS}
        positionClassName="bottom-4 left-20"
      />
      <ScenarioBar />
    </>
  );
  const props = { feedback, open, onOpenChange, chrome };

  if (variant === "B") return <VariantB {...props} />;
  if (variant === "C") return <VariantC {...props} />;
  if (variant === "D") return <VariantD {...props} />;
  return <VariantA {...props} />;
}

// Not part of the design: sets the cases the variants must survive.
function ScenarioBar() {
  const state = useProtoState();

  return (
    <div className="fixed bottom-16 left-20 z-[100] flex items-center gap-2 rounded-full bg-fuchsia-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xl ring-2 ring-fuchsia-300 max-sm:hidden">
      <select
        aria-label="Reviewer channel"
        className="bg-transparent outline-none"
        value={state.channel}
        onChange={(event) => setChannel(event.target.value as ReviewerChannel)}
      >
        {Object.entries(CHANNELS).map(([value, label]) => (
          <option key={value} value={value} className="text-black">
            {label}
          </option>
        ))}
      </select>
      <span className="opacity-50">|</span>
      <select
        aria-label="Fixture"
        className="bg-transparent outline-none"
        value={state.isSeeded ? "seeded" : "empty"}
        onChange={(event) => setIsSeeded(event.target.value === "seeded")}
      >
        <option value="seeded" className="text-black">
          Busy Feedback
        </option>
        <option value="empty" className="text-black">
          Untouched Feedback
        </option>
      </select>
    </div>
  );
}
