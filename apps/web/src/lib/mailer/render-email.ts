import { render } from "@react-email/components";
import type { ReactElement } from "react";

/**
 * Renders one template to the HTML body and its plain-text part, so the two
 * never drift apart.
 */
export async function renderEmail(element: ReactElement) {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return { html, text };
}
