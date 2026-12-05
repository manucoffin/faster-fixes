import { AngularIcon } from "@workspace/ui/components/icons/angular-icon";
import { JavascriptIcon } from "@workspace/ui/components/icons/javascript-icon";
import { ReactIcon } from "@workspace/ui/components/icons/react-icon";
import { SvelteIcon } from "@workspace/ui/components/icons/svelte-icon";
import { VueIcon } from "@workspace/ui/components/icons/vue-icon";
import { cn } from "@workspace/ui/lib/utils";
import type { ComponentType } from "react";

type Embed = {
  label: string;
  Icon: ComponentType<{ className?: string }>;
  iconClassName: string;
};

const embeds: Embed[] = [
  {
    label: "React",
    Icon: ReactIcon,
    iconClassName: "text-[#087EA4] dark:text-[#58C4DC]",
  },
  { label: "Vue", Icon: VueIcon, iconClassName: "text-[#42B883]" },
  { label: "Angular", Icon: AngularIcon, iconClassName: "text-[#DD0031]" },
  { label: "Svelte", Icon: SvelteIcon, iconClassName: "text-[#FF3E00]" },
  {
    label: "Script tag",
    Icon: JavascriptIcon,
    iconClassName: "bg-black text-[#F7DF1E]",
  },
];

export function WorksWithSection() {
  return (
    <section className="w-full pb-12 md:pb-16">
      <div className="container mx-auto flex flex-col items-center px-4">
        <p className="text-muted-foreground">Works with your stack</p>

        <ul className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {embeds.map(({ label, Icon, iconClassName }) => (
            <li
              key={label}
              className="flex items-center gap-2 rounded-full border bg-muted/30 px-4 py-2"
            >
              <Icon className={cn("size-4 shrink-0", iconClassName)} />
              <span className="text-sm font-medium">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
