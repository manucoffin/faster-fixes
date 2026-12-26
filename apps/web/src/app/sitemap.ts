import { APP_URL } from "@/app/_constants/app";
import { blogSource } from "@/lib/blog/source";
import { source } from "@/lib/docs/source";
import type { MetadataRoute } from "next";

const weeklyPages: [path: string, priority: number][] = [
  ["", 1],
  ["/pricing", 0.8],
  ["/docs", 0.8],
  ["/open-source", 0.8],
  ["/vs/bugherd", 0.8],
  ["/vs/marker-io", 0.8],
  ["/vs/usersnap", 0.8],
  ["/vs/userback", 0.8],
  ["/vs/atarim", 0.8],
  ["/vs/gleap", 0.8],
  ["/vs/ruttl", 0.8],
  ["/vs/markup-io", 0.8],
  ["/alternatives/markup-io", 0.8],
  ["/alternatives/userback", 0.8],
  ["/alternatives/bugherd", 0.8],
  ["/alternatives/atarim", 0.8],
  ["/alternatives/ruttl", 0.8],
  ["/alternatives/usersnap", 0.8],
  ["/alternatives/gleap", 0.8],
  ["/alternatives/marker-io", 0.8],
  ["/integrations/github", 0.7],
  ["/integrations/linear", 0.7],
  ["/integrations/jira", 0.7],
  ["/integrations/trello", 0.7],
  ["/integrations/slack", 0.7],
  ["/integrations/mcp", 0.7],
  ["/features", 0.7],
  ["/features/website-annotation", 0.8],
  ["/features/actionable-bug-reports", 0.8],
  ["/features/narrated-recording", 0.8],
  ["/blog", 0.7],
];

const legalPages = ["/privacy-policy", "/terms", "/terms-of-sale"];

export default function sitemap(): MetadataRoute.Sitemap {
  // The /docs index is listed explicitly above with a higher priority, and
  // noindex pages must not be advertised — both would otherwise be emitted here.
  const docPages = source
    .getPages()
    .filter(
      (page) =>
        page.url !== "/docs" && !(page.type === "docs" && page.data.noindex),
    )
    .map((page) => ({
      url: `${APP_URL}${page.url}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

  const blogPages = blogSource.getPages().map((page) => ({
    url: `${APP_URL}${page.url}`,
    lastModified: page.data.updatedAt
      ? new Date(page.data.updatedAt)
      : new Date(page.data.date),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  return [
    ...weeklyPages.map(([path, priority]) => ({
      url: `${APP_URL}${path}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority,
    })),
    ...blogPages,
    ...docPages,
    ...legalPages.map((path) => ({
      url: `${APP_URL}${path}`,
      lastModified: new Date(),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];
}
