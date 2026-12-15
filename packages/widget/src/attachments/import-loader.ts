import type { LoadAttachments } from "./contract.js";

/**
 * Loads the Attachments code for a framework Embed. The site's bundler splits
 * the dynamic `import()` into its own chunk, downloaded the first time the
 * paperclip is used.
 */
export const importAttachments: LoadAttachments = () =>
  import("./index.js").catch(() => null);
