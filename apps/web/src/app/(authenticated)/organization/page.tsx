import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { OrganizationTabs } from "./_features/organization-tabs.client";

export default function organizationPage() {
  return (
    <DashboardPageContent
      breadcrumbs={[{ label: "Organization" }, { label: "Settings" }]}
    >
      <OrganizationTabs />
    </DashboardPageContent>
  );
}
