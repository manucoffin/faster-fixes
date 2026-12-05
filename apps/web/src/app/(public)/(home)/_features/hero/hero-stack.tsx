import { AngularIcon } from "@workspace/ui/components/icons/angular-icon";
import { JavascriptIcon } from "@workspace/ui/components/icons/javascript-icon";
import { ReactIcon } from "@workspace/ui/components/icons/react-icon";
import { SvelteIcon } from "@workspace/ui/components/icons/svelte-icon";
import { VueIcon } from "@workspace/ui/components/icons/vue-icon";
import { cn } from "@workspace/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import type { ComponentType } from "react";

type Embed = {
  label: string;
  Icon: ComponentType<{ className?: string }>;
  iconClassName: string;
  guide: Route;
};

const embeds: Embed[] = [
  {
    label: "React",
    Icon: ReactIcon,
    iconClassName: "text-[#087EA4] dark:text-[#58C4DC]",
    guide: "/docs/widget/install/react" as Route,
  },
  {
    label: "Vue",
    Icon: VueIcon,
    iconClassName: "text-[#42B883]",
    guide: "/docs/widget/install/vue" as Route,
  },
  {
    label: "Angular",
    Icon: AngularIcon,
    iconClassName: "text-[#DD0031]",
    guide: "/docs/widget/install/angular" as Route,
  },
  {
    label: "Svelte",
    Icon: SvelteIcon,
    iconClassName: "text-[#FF3E00]",
    guide: "/docs/widget/install/svelte" as Route,
  },
  {
    label: "Script tag",
    Icon: JavascriptIcon,
    iconClassName: "rounded-[2px] bg-black text-[#F7DF1E]",
    guide: "/docs/widget/install/script-embed" as Route,
  },
];

// The bento's full-width tile: each Embed links to its install guide.
export function HeroStack() {
  return (
    <div className="col-span-2 flex flex-col gap-4 rounded-2xl border bg-background/80 p-5 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between lg:col-span-4">
      <div>
        <p className="font-medium">Works with your stack.</p>
        <p className="text-sm text-muted-foreground">
          One package per framework, or a single script tag.
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {embeds.map(({ label, Icon, iconClassName, guide }) => (
          <li key={label}>
            <Link
              href={guide}
              className="flex items-center gap-2 rounded-full border bg-muted/30 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
            >
              <Icon className={cn("size-4 shrink-0", iconClassName)} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
