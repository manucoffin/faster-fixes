import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { EMAIL_PREVIEW_DIRECTORY } from "@/lib/mailer/console";

// A name the console mailer writes, so no path can leave the preview folder
const PREVIEW_FILE = /^[\w-]+\.html$/;

export async function GET(
  _request: Request,
  context: RouteContext<"/dev/emails/[file]">,
) {
  // The console mailer refuses production: `next build` sets NODE_ENV, so no deployment serves it.
  if (process.env.NODE_ENV === "production") {
    return new Response("Not found", { status: 404 });
  }

  const { file } = await context.params;
  if (!PREVIEW_FILE.test(file)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const html = await readFile(join(EMAIL_PREVIEW_DIRECTORY, file), "utf8");
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
