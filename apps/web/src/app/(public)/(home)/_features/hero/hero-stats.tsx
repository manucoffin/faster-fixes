import { getNpmMonthlyDownloads } from "@/app/(public)/_services/get-npm-monthly-downloads";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import { formatDownloadFloor } from "../../_helpers/format-download-floor";

const NPM_PACKAGE_URL = "https://www.npmjs.com/package/@fasterfixes/core";

const tileClassName =
  "flex flex-col-reverse justify-end gap-2 rounded-2xl border bg-background/80 px-5 py-4 backdrop-blur-sm";
const valueClassName =
  "text-4xl font-medium tracking-tight tabular-nums lg:text-5xl";

// Three tiles of the hero bento: `contents` lets each one sit in the parent
// grid while the figures stay one description list.
export async function HeroStats() {
  const { downloads } = await getNpmMonthlyDownloads();

  return (
    <dl className="contents">
      <div
        data-demo-pin-target="hero-downloads"
        className={cn(
          tileClassName,
          "relative col-span-2 transition-colors hover:bg-muted lg:col-span-1",
        )}
      >
        <dt className="text-sm text-muted-foreground">
          {/* The overlay link makes the whole tile open the npm page. */}
          <a
            href={NPM_PACKAGE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 after:absolute after:inset-0 after:rounded-2xl"
          >
            monthly npm downloads
            <ArrowUpRightIcon className="size-3.5" />
          </a>
        </dt>
        <dd className={valueClassName}>{formatDownloadFloor(downloads)}</dd>
      </div>
      <div data-demo-pin-target="hero-feedback-count" className={tileClassName}>
        <dt className="text-sm text-muted-foreground">
          feedback items collected
        </dt>
        <dd className={valueClassName}>5,000+</dd>
      </div>
      <div className={tileClassName}>
        <dt className="text-sm text-muted-foreground">developers</dt>
        <dd className={valueClassName}>200+</dd>
      </div>
    </dl>
  );
}
