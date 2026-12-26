import { APP_URL } from "@/app/_constants/app";
import { AUTHOR } from "@/app/_constants/author";
import { PUBLISHER_LOGO, SITE_LANGUAGE, SITE_NAME } from "@/app/_constants/seo";
import { MdxLink } from "@/app/_components/mdx/mdx-link";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { blogSource } from "@/lib/blog/source";
import { getContentMDXComponents } from "mdx-components";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { BlogPosting, WithContext } from "schema-dts";
import { JsonLd } from "@/app/_components/seo/json-ld";
import { AuthorCard } from "./_features/author-card/author-card";
import { TableOfContents } from "./_features/table-of-contents/table-of-contents";
import { formatPostDate } from "../_helpers/format-post-date";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return blogSource
    .getPages()
    .map((page) => ({ slug: page.slugs[0] }))
    .filter((p): p is Params => Boolean(p.slug));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = blogSource.getPage([slug]);
  if (!page) return {};

  const title = page.data.metaTitle ?? page.data.title;
  const description = page.data.metaDescription ?? page.data.description;
  const url = `${APP_URL}/blog/${slug}`;

  return {
    title,
    description,
    keywords: page.data.keywords,
    alternates: { canonical: page.data.canonicalUrl ?? url },
    ...buildSocialMetadata({
      path: `/blog/${slug}`,
      title,
      description,
      imageAlt: page.data.title,
      article: {
        publishedTime: page.data.date,
        modifiedTime: page.data.updatedAt ?? page.data.date,
      },
    }),
  };
}

type BlogPostPageProps = { params: Promise<Params> };

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const page = blogSource.getPage([slug]);
  if (!page) notFound();

  const MDX = page.data.body;
  const postUrl = `${APP_URL}/blog/${slug}`;
  const ogUrl = `${APP_URL}/og/blog/${slug}`;
  const description = page.data.metaDescription ?? page.data.description ?? "";

  const blogPostingJsonLd: WithContext<BlogPosting> = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: page.data.title,
    description,
    url: postUrl,
    datePublished: page.data.date,
    dateModified: page.data.updatedAt ?? page.data.date,
    image: ogUrl,
    inLanguage: SITE_LANGUAGE,
    mainEntityOfPage: { "@type": "WebPage", "@id": postUrl },
    articleSection: page.data.tags?.[0],
    keywords: page.data.keywords?.join(", "),
    author: {
      "@type": "Person",
      "@id": AUTHOR.id,
      name: AUTHOR.name,
      url: AUTHOR.website,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: APP_URL,
      logo: {
        "@type": "ImageObject",
        url: `${APP_URL}${PUBLISHER_LOGO.url}`,
        width: PUBLISHER_LOGO.width,
        height: PUBLISHER_LOGO.height,
      },
    },
  };

  return (
    <>
      <JsonLd data={blogPostingJsonLd} />
      <BreadcrumbSchema
        items={[
          { name: SITE_NAME, url: APP_URL },
          { name: "Blog", url: `${APP_URL}/blog` },
          { name: page.data.title, url: postUrl },
        ]}
      />
      <article className="mx-auto max-w-2xl px-4 py-12 text-xl">
        <header className="mb-8">
          <h1 className="text-4xl font-bold tracking-tight">
            {page.data.title}
          </h1>
          <time
            dateTime={page.data.date}
            className="text-lg text-muted-foreground"
          >
            {formatPostDate(page.data.date)}
          </time>
        </header>

        <Image
          src={`/og/blog/${slug}`}
          alt={page.data.title}
          width={1200}
          height={630}
          sizes="(max-width: 672px) 100vw, 672px"
          className="mb-6 h-auto w-full rounded-lg"
          unoptimized
          preload
        />

        <TableOfContents headings={page.data.toc} />

        <div className="prose-xl dark:prose-invert prose max-w-none font-serif">
          <MDX components={getContentMDXComponents({ a: MdxLink })} />
        </div>

        <AuthorCard />
      </article>
    </>
  );
}
