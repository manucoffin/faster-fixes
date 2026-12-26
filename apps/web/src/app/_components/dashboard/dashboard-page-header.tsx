import type { ReactNode } from "react";

type DashboardPageHeaderProps = {
  title: string;
  actions?: ReactNode;
};

export function DashboardPageHeader({
  title,
  actions,
}: DashboardPageHeaderProps) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <h1 className="text-2xl font-bold text-foreground">{title}</h1>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
