"use client";

import { useActiveProject } from "@/app/_domains/project/active-project/active-project-provider.client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar";
import { Skeleton } from "@workspace/ui/components/skeleton";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { InboxCountBadge } from "./inbox-count-badge.client";
import { NoProjectsCard } from "./no-projects-card.client";
import { PROJECT_NAVIGATION_ITEMS } from "./project-navigation-items";

export function ProjectNavigation() {
  const { activeProject, projectsQuery } = useActiveProject();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return matchQueryStatus(projectsQuery, {
    Loading: (
      <SidebarGroup>
        <div className="flex flex-col gap-2 px-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </SidebarGroup>
    ),
    Errored: (error) => (
      <SidebarGroup>
        <div className="mx-2 flex flex-col gap-1 rounded-lg border border-dashed border-sidebar-border p-4 text-center">
          <p className="text-sm font-medium text-destructive">
            Failed to load your projects
          </p>
          <p className="text-xs text-muted-foreground">
            {getErrorMessage(error)}
          </p>
        </div>
      </SidebarGroup>
    ),
    Empty: <NoProjectsCard />,
    Success: () =>
      activeProject ? (
        <SidebarGroup>
          <SidebarMenu>
            {PROJECT_NAVIGATION_ITEMS.map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  asChild
                  isActive={
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`)
                  }
                  tooltip={item.label}
                  className="data-[active=true]:[&>svg]:text-primary"
                >
                  <Link href={item.href} onClick={() => setOpenMobile(false)}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
                {item.href === "/inbox" && (
                  <InboxCountBadge projectId={activeProject.id} />
                )}
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      ) : (
        <></>
      ),
  });
}
