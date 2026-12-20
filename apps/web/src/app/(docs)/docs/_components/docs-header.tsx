import { GitHubStarsHeaderLink } from "@/app/(public)/_features/github-stars/github-stars-header-link.client";
import { AppLogo, AppLogoMark } from "@/app/_components/app-logo";
import { ThemeToggle } from "@/app/_components/theme-toggle.client";
import {
  FullSearchTrigger,
  SearchTrigger,
} from "fumadocs-ui/layouts/shared/slots/search-trigger";
import { DocsHeaderNav } from "./docs-header-nav.client";

export function DocsHeader() {
  return (
    <header className="sticky top-0 z-40 h-(--fd-banner-height) border-b border-border bg-background/90 backdrop-blur-md">
      <div className="grid h-full grid-cols-[1fr_auto_1fr] items-center gap-4 px-4">
        <div className="flex items-center">
          <AppLogo className="hidden sm:block" />
          <AppLogoMark className="sm:hidden" />
        </div>
        <DocsHeaderNav />
        <div className="flex items-center justify-end gap-2">
          {/* Below md, Fumadocs' own bar holds the search beside the menu button. */}
          <SearchTrigger className="cursor-pointer max-md:hidden lg:hidden" />
          <FullSearchTrigger className="hidden h-9 w-48 rounded-md lg:inline-flex xl:w-60" />
          <div className="hidden sm:block">
            <GitHubStarsHeaderLink />
          </div>
          <ThemeToggle size="icon" variant="ghost" />
        </div>
      </div>
    </header>
  );
}
