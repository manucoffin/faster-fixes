import { Footer } from "@/app/(public)/_components/footer";
import { source } from "@/lib/docs/source";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsHeader } from "./_components/docs-header";
import {
  DocsSidebarFolder,
  DocsSidebarItem,
} from "./_components/docs-sidebar.client";

export default function Layout({ children }: LayoutProps<"/docs">) {
  return (
    // Fumadocs sizes the sticky sidebar and TOC below its banner height, which
    // the docs header takes: h-14 plus its border. Anything else rendered above
    // the docs would push the sidebar's bottom off-screen by its own height.
    <div className="[--fd-banner-height:calc(3.5rem+1px)]">
      <DocsHeader />
      <DocsLayout
        tree={source.getPageTree()}
        nav={{ title: "" }}
        themeSwitch={{ enabled: false }}
        // The header links switch between the two documentations.
        tabs={false}
        sidebar={{
          collapsible: false,
          // Sections start open, the groups inside them closed.
          defaultOpenLevel: 1,
          // Fumadocs' block above the pages: its search is in the docs header,
          // which leaves only an empty title link.
          className: "[&>:first-child]:hidden",
          components: { Folder: DocsSidebarFolder, Item: DocsSidebarItem },
        }}
      >
        {children}
      </DocsLayout>
      <Footer />
    </div>
  );
}
