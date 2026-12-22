import {
  checkResourceLimit,
  getNarratedRecordingAllowance,
  resolveOrganizationPlan,
} from "@/server/auth/subscription";
import { prisma } from "@workspace/db";

type GetWidgetConfigInput = {
  organizationId: string;
  /** The Project's widget config, as the Project resolution includes it. */
  widgetConfig: { enabled: boolean } | null;
};

/**
 * What an embedding page needs to render the widget: whether the Project left
 * it on, whether its Plan still carries the Faster Fixes branding, and what its
 * Plan allows of a narrated Recording. A Project with no widget config row
 * counts as enabled, so a widget installed before the setting existed keeps
 * working. The narrated Recording fields serve display only: the refusal at
 * the upload is what binds. Attachments are always offered: a full Attachment
 * storage refuses each file, never the paperclip. The field exists so that a
 * recent Widget shows no paperclip against an older server. The conversation
 * is announced for the same reason: a recent Widget in front of an older
 * server keeps the popover.
 */
export async function getWidgetConfig({
  organizationId,
  widgetConfig,
}: GetWidgetConfigInput) {
  const [plan, allowance, feedbackCapacity] = await Promise.all([
    resolveOrganizationPlan(organizationId, prisma),
    getNarratedRecordingAllowance(organizationId, prisma),
    // A narrated Recording is a Feedback: a Plan at its Feedback count cannot
    // receive one either.
    checkResourceLimit(organizationId, "feedbacks", prisma),
  ]);

  return {
    enabled: widgetConfig?.enabled ?? true,
    branding: !plan.limits.whiteLabel,
    narratedRecordingOffered: allowance.allowed && feedbackCapacity.allowed,
    narratedRecordingMaxDurationSeconds: allowance.maxDurationSeconds,
    attachmentsOffered: true,
    conversationOffered: true,
  };
}

export type GetWidgetConfigOutput = Awaited<ReturnType<typeof getWidgetConfig>>;
