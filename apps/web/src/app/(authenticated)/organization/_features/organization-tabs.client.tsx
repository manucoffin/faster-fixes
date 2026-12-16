"use client";

import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { canManageMembers } from "@/app/_domains/organization/_helpers/organization-roles";
import { useActiveMemberRole } from "@/lib/auth";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { parseAsString, useQueryState } from "nuqs";
import { OrganizationGeneralTab } from "./general/organization-general-tab.client";
import { LeaveOrganizationSection } from "./leave-organization/leave-organization-section.client";
import { OrganizationLabelsTab } from "./labels/organization-labels-tab.client";
import { InviteMemberButton } from "./members/invite-member-button.client";
import { OrganizationMembersTab } from "./members/organization-members-tab.client";
import { NotificationPreferences } from "./notification-preferences.client";

export function OrganizationTabs() {
  const { data: memberRole } = useActiveMemberRole();
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault("general"),
  );

  const showManagementTabs = canManageMembers(memberRole?.role ?? "");

  // A plain member has no Members or Notifications tab: their General tab
  // holds their own notification settings and the way out. An address naming
  // a tab they lack opens General.
  const shownTab = showManagementTabs || tab === "labels" ? tab : "general";

  return (
    <Tabs value={shownTab} onValueChange={setTab}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          {showManagementTabs && (
            <TabsTrigger value="members">Members</TabsTrigger>
          )}
          {showManagementTabs && (
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
          )}
          <TabsTrigger value="labels">Labels</TabsTrigger>
        </TabsList>

        {shownTab === "members" && <InviteMemberButton />}
      </div>

      <TabsContent value="general" className="mt-6">
        {showManagementTabs ? (
          <OrganizationGeneralTab />
        ) : (
          <div className="flex flex-col gap-12">
            <NotificationPreferences />

            <DashboardSection
              title="Leave organization"
              description="Leave this organization if you no longer wish to be a member"
              cardTitle="Leave organization"
              cardClassName="lg:max-w-md"
            >
              <LeaveOrganizationSection />
            </DashboardSection>
          </div>
        )}
      </TabsContent>

      {showManagementTabs && (
        <TabsContent value="members" className="mt-6">
          <OrganizationMembersTab />
        </TabsContent>
      )}

      {showManagementTabs && (
        <TabsContent value="notifications" className="mt-6">
          <NotificationPreferences />
        </TabsContent>
      )}

      <TabsContent value="labels" className="mt-6">
        <OrganizationLabelsTab />
      </TabsContent>
    </Tabs>
  );
}
