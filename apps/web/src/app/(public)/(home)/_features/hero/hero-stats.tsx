import { getNpmMonthlyDownloads } from "@/app/(public)/_services/get-npm-monthly-downloads";
import { formatDownloadFloor } from "../../_helpers/format-download-floor";

const NPM_PACKAGE_URL = "https://www.npmjs.com/package/@fasterfixes/core";

export async function HeroStats() {
  const { downloads } = await getNpmMonthlyDownloads();

  return (
    <dl
      data-demo-pin-target="hero-stats"
      className="mt-8 grid w-full max-w-lg grid-cols-3 gap-4 border-t pt-6 sm:gap-6"
    >
      <div className="flex flex-col-reverse justify-end gap-1">
        <dt className="text-sm text-muted-foreground">
          <a
            href={NPM_PACKAGE_URL}
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 hover:underline"
          >
            monthly npm downloads
          </a>
        </dt>
        <dd className="text-2xl font-medium tabular-nums md:text-3xl">
          {formatDownloadFloor(downloads)}
        </dd>
      </div>
      <div className="flex flex-col-reverse justify-end gap-1">
        <dt className="text-sm text-muted-foreground">
          feedback items collected
        </dt>
        <dd className="text-2xl font-medium tabular-nums md:text-3xl">
          5,000+
        </dd>
      </div>
      <div className="flex flex-col-reverse justify-end gap-1">
        <dt className="text-sm text-muted-foreground">developers</dt>
        <dd className="text-2xl font-medium tabular-nums md:text-3xl">200+</dd>
      </div>
    </dl>
  );
}
