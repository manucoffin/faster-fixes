"use client";

import { getInboxBadge } from "@/app/(authenticated)/(project)/inbox/_helpers/inbox-badge";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { SidebarMenuBadge } from "@workspace/ui/components/sidebar";
import { useQuery } from "@tanstack/react-query";

type InboxCountBadgeProps = {
  projectId: string;
};

// The Feedback of the open Project that are New or Awaiting reply.
export function InboxCountBadge({ projectId }: InboxCountBadgeProps) {
  const trpc = useTRPC();
  const countQuery = useQuery(
    trpc.authenticated.projects.feedback.countToHandle.queryOptions({
      projectId,
    }),
  );

  // A failed or pending count shows no badge: the Inbox itself surfaces errors.
  if (!countQuery.data) {
    return null;
  }
  const badge = getInboxBadge(countQuery.data);
  if (badge.count === 0) {
    return null;
  }

  return (
    <SidebarMenuBadge
      aria-label={badge.label}
      className="bg-primary/10 text-primary peer-hover/menu-button:text-primary peer-data-[active=true]/menu-button:text-primary"
    >
      {badge.count > 99 ? "99+" : badge.count}
    </SidebarMenuBadge>
  );
}
