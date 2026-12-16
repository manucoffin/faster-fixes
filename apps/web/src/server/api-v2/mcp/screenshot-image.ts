import type { ImageContent } from "@modelcontextprotocol/server";

import { getStorageObject } from "@/server/storage/objects";

/** The largest Screenshot a tool answer carries as an image. */
export const MCP_SCREENSHOT_MAX_BYTES = 3 * 1024 * 1024;

type StoredScreenshot = { key: string; contentType: string; size: number };

/**
 * The Screenshot as an image block, read from storage by the server, or
 * `null` when it is too large or cannot be read: the Markdown still links to
 * it, so a missing image never fails the read.
 */
export async function readScreenshotImage(
  screenshot: StoredScreenshot | null,
): Promise<ImageContent | null> {
  if (!screenshot || !screenshot.contentType.startsWith("image/")) return null;
  if (screenshot.size > MCP_SCREENSHOT_MAX_BYTES) return null;

  try {
    const bytes = await getStorageObject({ key: screenshot.key });
    // The stored size may disagree with the recorded one.
    if (!bytes || bytes.length > MCP_SCREENSHOT_MAX_BYTES) return null;
    return {
      type: "image",
      data: bytes.toString("base64"),
      mimeType: screenshot.contentType,
    };
  } catch {
    return null;
  }
}
