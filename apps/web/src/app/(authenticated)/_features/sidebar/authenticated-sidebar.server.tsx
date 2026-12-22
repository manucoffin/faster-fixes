import { AppLogoMark } from "@/app/_components/app-logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@workspace/ui/components/sidebar";
import { ArrowUpRight, BookOpen } from "lucide-react";
import * as React from "react";
import { OrganizationNavigation } from "./organization/organization-navigation.client";
import { OrganizationSwitcher } from "./organization/organization-switcher.client";
import { ProjectNavigation } from "./project/project-navigation.client";
import { ProjectsLink } from "./projects-link.client";
import { SidebarUserDropdown } from "./sidebar-user-dropdown.client";

export async function AuthenticatedSidebar({
  ...props
}: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar {...props}>
      <SidebarHeader>
        <div className="flex items-center gap-2">
          <AppLogoMark className="shrink-0 px-1" />
          <OrganizationSwitcher />
        </div>
      </SidebarHeader>

      <SidebarContent>
        <ProjectsLink />
        <SidebarSeparator />
        <ProjectNavigation />
        <SidebarSeparator />
        <OrganizationNavigation />
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Documentation">
              <a href="/docs" target="_blank" rel="noopener noreferrer">
                <BookOpen />
                <span>Documentation</span>
                <ArrowUpRight className="size-3.5 text-muted-foreground" />
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarUserDropdown />
      </SidebarFooter>
    </Sidebar>
  );
}
