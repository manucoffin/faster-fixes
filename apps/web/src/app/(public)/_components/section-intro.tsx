import { cn } from "@workspace/ui/lib/utils";
import type { ReactNode } from "react";

type SectionIntroProps = {
  eyebrow: string;
  title: ReactNode;
  // The optional paragraph under the title.
  children?: ReactNode;
  introClassName?: string;
};

export function SectionIntro({
  eyebrow,
  title,
  children,
  introClassName,
}: SectionIntroProps) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="mb-3 text-sm font-semibold tracking-wider text-muted-foreground uppercase">
        {eyebrow}
      </p>
      <h2 className="text-3xl font-bold md:text-4xl">{title}</h2>
      {children && (
        <p className={cn("mt-4 text-lg text-muted-foreground", introClassName)}>
          {children}
        </p>
      )}
    </div>
  );
}
