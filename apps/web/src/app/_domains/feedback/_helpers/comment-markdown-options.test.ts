import Markdown from "react-markdown";
import { describe, expect, it } from "vitest";

import {
  commentMarkdownOptions,
  isSafeCommentUrl,
} from "./comment-markdown-options";

type RenderedNode =
  | string
  | number
  | null
  | undefined
  | boolean
  | RenderedNode[]
  | { type: unknown; props: Record<string, unknown> };

// Serialises the element tree react-markdown returns, so a case reads as the
// markup a browser would receive, without a DOM.
function toMarkup(node: RenderedNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }
  if (Array.isArray(node)) return node.map(toMarkup).join("");
  const { children, ...attributes } = node.props;
  const inner = toMarkup(children as RenderedNode);
  if (typeof node.type !== "string") return inner;
  const attributeText = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${String(value)}"`)
    .join("");
  return `<${node.type}${attributeText}>${inner}</${node.type}>`;
}

function renderComment(body: string): string {
  return toMarkup(
    Markdown({ ...commentMarkdownOptions, children: body }) as RenderedNode,
  );
}

describe("commentMarkdownOptions", () => {
  it("renders common Markdown", () => {
    const markup = renderComment(
      [
        "A **bold** and _soft_ word with `code`.",
        "",
        "- one",
        "- two",
        "",
        "> quoted",
        "",
        "```",
        "const a = 1;",
        "```",
      ].join("\n"),
    );

    expect(markup).toContain("<strong>bold</strong>");
    expect(markup).toContain("<em>soft</em>");
    expect(markup).toContain("<code>code</code>");
    expect(markup).toContain("<li>one</li>");
    expect(markup).toContain("<blockquote>");
    expect(markup).toContain("<pre><code>const a = 1;\n</code></pre>");
  });

  it("opens a link in a new tab without a referrer", () => {
    expect(renderComment("[the page](https://example.com/a)")).toBe(
      '<p><a href="https://example.com/a" target="_blank" rel="noopener noreferrer">the page</a></p>',
    );
  });

  it("shows raw HTML as text, never as HTML", () => {
    expect(
      renderComment(
        'Look <b onclick="steal()">here</b>\n\n<script>alert(1)</script>',
      ),
    ).toBe(
      '<p>Look &lt;b onclick="steal()"&gt;here&lt;/b&gt;</p>\n<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
  });

  it("renders an image as a link to its URL and never as an image", () => {
    const markup = renderComment(
      "![the bug](https://tracker.example/pixel.png)",
    );

    expect(markup).not.toContain("<img");
    expect(markup).toBe(
      '<p><a href="https://tracker.example/pixel.png" target="_blank" rel="noopener noreferrer">the bug</a></p>',
    );
  });

  it("renders an image without alt text as a link labelled with its URL", () => {
    expect(renderComment("![](https://example.com/a.png)")).toContain(
      ">https://example.com/a.png</a>",
    );
  });

  it("renders a javascript: link as its text only", () => {
    const markup = renderComment("[click me](javascript:alert(1))");

    expect(markup).toBe("<p>click me</p>");
  });

  it("renders a javascript: image as its text only", () => {
    expect(renderComment("![x](javascript:alert(1))")).toBe("<p>x</p>");
  });
});

describe("isSafeCommentUrl", () => {
  it.each([
    ["https://example.com", true],
    ["http://example.com", true],
    ["mailto:team@example.com", true],
    ["javascript:alert(1)", false],
    ["JaVaScRiPt:alert(1)", false],
    ["data:text/html,hi", false],
    ["/relative/path", false],
    [undefined, false],
  ])("%s is %s", (url, expected) => {
    expect(isSafeCommentUrl(url)).toBe(expected);
  });
});
