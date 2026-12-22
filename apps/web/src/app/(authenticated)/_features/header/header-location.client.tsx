"use client";

import { Breadcrumbs } from "@/app/_components/dashboard/breadcrumbs.client";
import { usePathname } from "next/navigation";
import { isProjectPath } from "../sidebar/project/project-navigation-items";
import { HeaderProjectSwitcher } from "./header-project-switcher.client";

export function HeaderLocation() {
  // An Organization or account page concerns no Project: naming one there
  // would misstate what the page applies to.
  const showsProject = isProjectPath(usePathname());

  return (
    <>
      {showsProject && <HeaderProjectSwitcher />}
      <div className="hidden md:block">
        <Breadcrumbs hasLeadingItem={showsProject} />
      </div>
    </>
  );
}
