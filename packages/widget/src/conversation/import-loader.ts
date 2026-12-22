import type { LoadConversation } from "./contract.js";

/**
 * Loads the conversation code for a framework Embed. The site's bundler
 * splits the dynamic `import()` into its own chunk, downloaded the first time
 * the panel opens.
 */
export const importConversation: LoadConversation = () =>
  import("./index.js").catch(() => null);
