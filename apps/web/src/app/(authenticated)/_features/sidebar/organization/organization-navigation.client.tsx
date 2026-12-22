"use client";

import { usePlanGate } from "@/app/_domains/subscription";
import { canManageWebhooks } from "@/app/_domains/webhooks/_helpers/can-manage-webhooks";
import { useActiveMemberRole } from "@/lib/auth";
import { isCloud } from "@/utils/environment/env";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar";
import { Blocks, CreditCard, KeyRound, Sparkles, Webhook } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const BILLING_HREF = "/organization/billing";
const WEBHOOKS_HREF = "/developers/webhooks" as const;

const organizationItems = [
  { label: "Integrations", href: "/integrations" as const, icon: Blocks },
  {
    label: "API keys",
    href: "/developers/api-keys" as const,
    icon: KeyRound,
  },
  {
    label: "Webhooks",
    href: WEBHOOKS_HREF,
    icon: Webhook,
  },
];

export function OrganizationNavigation() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const { isFreePlan } = usePlanGate();
  const { data: memberRole } = useActiveMemberRole();

  const visibleItems = organizationItems.filter(
    (item) =>
      item.href !== WEBHOOKS_HREF || canManageWebhooks(memberRole?.role),
  );

  return (
    <SidebarGroup>
      <SidebarMenu>
        {visibleItems.map((item) => (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              asChild
              isActive={pathname.startsWith(item.href)}
              tooltip={item.label}
              className="data-[active=true]:[&>svg]:text-primary"
            >
              <Link href={item.href} onClick={() => setOpenMobile(false)}>
                <item.icon />
                <span>{item.label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}

        {isCloud() && (
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              isActive={pathname.startsWith(BILLING_HREF)}
              tooltip={isFreePlan ? "Upgrade" : "Billing"}
              className="data-[active=true]:[&>svg]:text-primary"
            >
              <Link href={BILLING_HREF} onClick={() => setOpenMobile(false)}>
                {isFreePlan ? (
                  <Sparkles className="text-amber-500" />
                ) : (
                  <CreditCard />
                )}
                <span>{isFreePlan ? "Upgrade" : "Billing"}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </SidebarGroup>
  );
}
