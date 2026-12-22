"use client";

import { cn } from "@workspace/ui/lib/utils";
import type { Folder, Item } from "fumadocs-core/page-tree";
import {
  SidebarFolder,
  SidebarFolderContent,
  SidebarFolderTrigger,
  SidebarItem,
  useFolderDepth,
} from "fumadocs-ui/components/sidebar/base";
import { useTreePath } from "fumadocs-ui/contexts/tree";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Each row draws its own stretch of the section's guide line, so the active
// page can colour its part of it.
const ROW_CLASS_NAME =
  "flex w-full items-center border-s py-2 pe-2 text-start text-fd-muted-foreground transition-colors wrap-anywhere hover:text-fd-foreground";

const CHEVRON_CLASS_NAME =
  "[&_[data-icon]]:ms-0 [&_[data-icon]]:size-3.5 [&_[data-icon]]:shrink-0 [&_[data-icon]]:text-fd-muted-foreground";

type DocsSidebarFolderProps = {
  item: Folder;
  children: ReactNode;
};

/** A top-level folder is a section; one inside a section is a group of pages. */
export function DocsSidebarFolder({ item, children }: DocsSidebarFolderProps) {
  const isSection = useFolderDepth() === 0;
  const isOnPath = useTreePath().includes(item);

  return (
    <SidebarFolder
      active={isOnPath}
      collapsible={item.collapsible}
      defaultOpen={item.defaultOpen}
      className={cn(isSection && "mb-5")}
    >
      <SidebarFolderTrigger
        className={cn(
          "cursor-pointer gap-1.5",
          CHEVRON_CLASS_NAME,
          isSection
            ? "flex w-full items-center pb-2 text-start font-semibold text-fd-foreground"
            : cn(ROW_CLASS_NAME, "ps-3 font-medium"),
        )}
      >
        {item.name}
      </SidebarFolderTrigger>
      <SidebarFolderContent>{children}</SidebarFolderContent>
    </SidebarFolder>
  );
}

type DocsSidebarItemProps = {
  item: Item;
};

export function DocsSidebarItem({ item }: DocsSidebarItemProps) {
  const isInGroup = useFolderDepth() > 1;
  const isActive = usePathname() === item.url;

  return (
    <SidebarItem
      href={item.url}
      external={item.external}
      active={isActive}
      icon={item.icon}
      className={cn(
        ROW_CLASS_NAME,
        isInGroup ? "ps-6" : "ps-3",
        "data-[active=true]:border-fd-primary data-[active=true]:font-medium data-[active=true]:text-fd-primary",
      )}
    >
      {item.name}
    </SidebarItem>
  );
}
