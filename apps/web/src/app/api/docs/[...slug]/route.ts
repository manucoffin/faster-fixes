import { source } from "@/lib/docs/source";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  props: { params: Promise<{ slug: string[] }> },
) {
  const { slug } = await props.params;
  const page = source.getPage(slug);
  // A generated reference page has no MDX file: its source is the OpenAPI
  // document, served at /api/v2/openapi.json.
  if (page?.type !== "docs") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // page.path already includes the .mdx extension (e.g. "widget/installation.mdx")
  const filePath = join(process.cwd(), "src/content/docs", page.path);

  try {
    const content = await readFile(filePath, "utf-8");
    return new NextResponse(content, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
