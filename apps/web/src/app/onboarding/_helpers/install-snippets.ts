export const REACT_INSTALL_COMMAND = "npm install @fasterfixes/react";

// The `@1` channel serves every 1.x release, so the snippet never needs editing for a fix.
export const SCRIPT_EMBED_URL =
  "https://cdn.jsdelivr.net/npm/@fasterfixes/widget@1/dist/widget.iife.js";

// A self-hosted instance passes its own origin: without it the widget talks to
// the cloud default and the Project ID is unknown there.
function providerOpenTag(projectId: string, apiOrigin?: string) {
  const origin = apiOrigin ? ` apiOrigin="${apiOrigin}"` : "";
  return `<FeedbackProvider projectId="${projectId}"${origin}>`;
}

export function buildProviderSnippet(projectId: string, apiOrigin?: string) {
  return `${providerOpenTag(projectId, apiOrigin)}
  {children}
</FeedbackProvider>`;
}

export function buildReactLayoutSnippet(projectId: string, apiOrigin?: string) {
  return `import { FeedbackProvider } from "@fasterfixes/react";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html>
      <body>
        ${providerOpenTag(projectId, apiOrigin)}
          {children}
        </FeedbackProvider>
      </body>
    </html>
  );
}`;
}

export function buildScriptEmbedSnippet(projectId: string, apiOrigin?: string) {
  const origin = apiOrigin ? ` data-api-origin="${apiOrigin}"` : "";
  return `<script src="${SCRIPT_EMBED_URL}" data-project-id="${projectId}"${origin} defer></script>`;
}
