import { APP_URL } from "@/app/_constants/app";
import { HowToSchema } from "@/app/_components/seo/how-to-schema";
import { source } from "@/lib/docs/source";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
} from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import { getDocsMDXComponents } from "mdx-components";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OpenAPIPage } from "./_components/openapi-page.client";
import { docsHowToSchemas } from "./_features/docs-how-to-schemas";

// Fumadocs has no option to drop the line under the previous and next titles:
// without a description it falls back to "Previous Page" and "Next Page".
const TITLE_ONLY_FOOTER = { className: "[&>a>p]:hidden" };

export default async function Page({ params }: PageProps<"/docs/[[...slug]]">) {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();

  if (page.type === "openapi") {
    return (
      <DocsPage full footer={TITLE_ONLY_FOOTER}>
        <DocsTitle>{page.data.title}</DocsTitle>
        {/* The operation's description opens the generated page itself. */}
        <DocsBody className="pb-12">
          <OpenAPIPage {...page.data.getOpenAPIPageProps()} />
        </DocsBody>
      </DocsPage>
    );
  }

  const MDX = page.data.body;
  const slugKey = page.slugs.join("/");
  const howTo = docsHowToSchemas[slugKey];

  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      footer={TITLE_ONLY_FOOTER}
    >
      <div className="flex items-center justify-between gap-4">
        <DocsTitle className="mb-0">{page.data.title}</DocsTitle>
        {page.slugs.length > 0 && (
          <MarkdownCopyButton
            markdownUrl={`/api/docs/${page.slugs.join("/")}`}
            className="not-prose shrink-0 cursor-pointer"
          />
        )}
      </div>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody className="pb-12">
        <MDX
          components={getDocsMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>

      {howTo && (
        <HowToSchema
          name={howTo.name}
          description={howTo.description}
          steps={howTo.steps}
        />
      )}
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(
  props: PageProps<"/docs/[[...slug]]">,
): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const canonicalPath =
    page.slugs.length > 0 ? `/docs/${page.slugs.join("/")}` : "/docs";

  // Sidebar labels ("Introduction") make weak SERP snippets, so metaTitle /
  // metaDescription override the snippet without changing the navigation.
  const { title, description, noindex } =
    page.type === "docs"
      ? {
          title: page.data.metaTitle ?? page.data.title,
          description: page.data.metaDescription ?? page.data.description,
          noindex: page.data.noindex,
        }
      : {
          title: page.data.title,
          description: page.data.description,
          noindex: false,
        };

  return {
    title,
    description,
    ...(noindex && { robots: { index: false, follow: true } }),
    alternates: {
      canonical: `${APP_URL}${canonicalPath}`,
    },
    ...buildSocialMetadata({ path: canonicalPath, title, description }),
  };
}
