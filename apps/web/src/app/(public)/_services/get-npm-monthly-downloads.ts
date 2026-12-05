import { z } from "zod";

// Every Embed depends on the core package, so its count covers all of them.
const NPM_DOWNLOADS_URL =
  "https://api.npmjs.org/downloads/point/last-month/@fasterfixes/core";

const NpmDownloadsSchema = z.object({
  downloads: z.number(),
});

export async function getNpmMonthlyDownloads() {
  try {
    const response = await fetch(NPM_DOWNLOADS_URL, {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return { downloads: null };
    }

    const parsed = NpmDownloadsSchema.safeParse(await response.json());

    return { downloads: parsed.success ? parsed.data.downloads : null };
  } catch {
    // The homepage renders at build time: an npm outage must not fail it.
    return { downloads: null };
  }
}

export type GetNpmMonthlyDownloadsOutput = Awaited<
  ReturnType<typeof getNpmMonthlyDownloads>
>;
