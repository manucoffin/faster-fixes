"use client";

import type { BreadcrumbItem } from "./breadcrumb-provider.client";
import { useSetBreadcrumbs } from "./breadcrumb-provider.client";

type PageBreadcrumbsProps = {
  items: BreadcrumbItem[];
};

export function PageBreadcrumbs({ items }: PageBreadcrumbsProps) {
  useSetBreadcrumbs(items);

  return null;
}
