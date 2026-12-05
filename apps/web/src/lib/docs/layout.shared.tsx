import type { DocsLayoutProps } from "fumadocs-ui/layouts/docs";

export function baseOptions(): Omit<DocsLayoutProps, "tree" | "children"> {
  return {
    nav: { title: "" },
    themeSwitch: { enabled: false },
    sidebar: {
      collapsible: false,
      // Fumadocs renders `---Title---` group labels from meta.json as the
      // sidebar's only <p>: styled as eyebrows so they don't read as links.
      className:
        "[&_p]:text-xs [&_p]:font-semibold [&_p]:tracking-wider [&_p]:text-fd-foreground [&_p]:uppercase",
    },
    // Fumadocs sizes the sticky sidebar and TOC below its banner height. The
    // site header (h-16 plus a 1px border) is sticky above the docs, so it
    // stands in as the banner: otherwise the sidebar's bottom sits off-screen.
    containerProps: { className: "[--fd-banner-height:calc(4rem+1px)]" },
  };
}
