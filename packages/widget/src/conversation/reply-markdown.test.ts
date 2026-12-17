import type { Nodes } from "mdast";
import { describe, expect, it } from "vitest";

import {
  describeMarkdownTree,
  describeReplyMarkdown,
  type MarkdownNode,
} from "./reply-markdown.js";

const text = (value: string): MarkdownNode => ({ kind: "text", value });

function tag(
  name: string,
  children: MarkdownNode[],
  attributes?: Record<string, string>,
): MarkdownNode {
  return attributes
    ? { kind: "element", tag: name, attributes, children }
    : { kind: "element", tag: name, children };
}

const externalLink = (href: string, children: MarkdownNode[]) =>
  tag("a", children, { href, target: "_blank", rel: "noopener noreferrer" });

describe("describeReplyMarkdown", () => {
  it("describes a plain sentence as a paragraph", () => {
    expect(describeReplyMarkdown("Fixed on staging.")).toEqual([
      tag("p", [text("Fixed on staging.")]),
    ]);
  });

  it("describes a tight list without paragraphs in its items", () => {
    expect(describeReplyMarkdown("- one\n- **two**")).toEqual([
      tag("ul", [
        tag("li", [text("one")]),
        tag("li", [tag("strong", [text("two")])]),
      ]),
    ]);
  });

  it("keeps the paragraphs of a loose list and its start number", () => {
    expect(describeReplyMarkdown("3. one\n\n4. two")).toEqual([
      tag(
        "ol",
        [
          tag("li", [tag("p", [text("one")])]),
          tag("li", [tag("p", [text("two")])]),
        ],
        { start: "3" },
      ),
    ]);
  });

  it("describes inline code and a code block", () => {
    expect(
      describeReplyMarkdown("Run `pnpm dev`:\n\n```sh\npnpm dev\n```"),
    ).toEqual([
      tag("p", [text("Run "), tag("code", [text("pnpm dev")]), text(":")]),
      tag("pre", [tag("code", [text("pnpm dev\n")])]),
    ]);
  });

  it("describes a quote", () => {
    expect(describeReplyMarkdown("> It still breaks.")).toEqual([
      tag("blockquote", [tag("p", [text("It still breaks.")])]),
    ]);
  });

  it("opens an https link in a new tab without a referrer", () => {
    expect(describeReplyMarkdown("[the fix](https://example.com/pr)")).toEqual([
      tag("p", [externalLink("https://example.com/pr", [text("the fix")])]),
    ]);
  });

  it("links a mailto address and a reference link", () => {
    expect(
      describeReplyMarkdown(
        "[Write](mailto:team@example.com) or see [docs].\n\n[docs]: https://example.com/docs",
      ),
    ).toEqual([
      tag("p", [
        externalLink("mailto:team@example.com", [text("Write")]),
        text(" or see "),
        externalLink("https://example.com/docs", [text("docs")]),
        text("."),
      ]),
    ]);
  });

  it("shows a javascript: link as its text", () => {
    expect(describeReplyMarkdown("[click](javascript:alert(1))")).toEqual([
      tag("p", [text("click")]),
    ]);
  });

  it("shows a relative link as its text", () => {
    expect(describeReplyMarkdown("[settings](/settings)")).toEqual([
      tag("p", [text("settings")]),
    ]);
  });

  it("shows a remote image as a link to its URL, never loading it", () => {
    expect(
      describeReplyMarkdown(
        "![mock-up](https://cdn.example.com/a.png) ![](https://cdn.example.com/b.png)",
      ),
    ).toEqual([
      tag("p", [
        externalLink("https://cdn.example.com/a.png", [text("mock-up")]),
        text(" "),
        externalLink("https://cdn.example.com/b.png", [
          text("https://cdn.example.com/b.png"),
        ]),
      ]),
    ]);
  });

  it("shows an image with an unsafe URL as its text", () => {
    expect(describeReplyMarkdown("![x](javascript:alert(1))")).toEqual([
      tag("p", [text("x")]),
    ]);
  });

  it("shows raw HTML as the text it is", () => {
    expect(
      describeReplyMarkdown(
        '<script>alert(1)</script>\n\nSee <img src=x onerror="alert(1)"> here.',
      ),
    ).toEqual([
      tag("p", [text("<script>alert(1)</script>")]),
      tag("p", [
        text("See "),
        text('<img src=x onerror="alert(1)">'),
        text(" here."),
      ]),
    ]);
  });

  it("describes nothing for an empty body", () => {
    expect(describeReplyMarkdown("")).toEqual([]);
  });
});

describe("describeMarkdownTree", () => {
  it("shows a node type it does not know as its text", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [
            { type: "text", value: "Before " },
            {
              type: "delete",
              children: [{ type: "text", value: "struck" }],
            },
          ],
        },
        {
          type: "table",
          children: [
            {
              type: "tableRow",
              children: [
                {
                  type: "tableCell",
                  children: [{ type: "text", value: "cell" }],
                },
              ],
            },
          ],
        },
      ],
    } satisfies Nodes;

    expect(describeMarkdownTree(tree)).toEqual([
      tag("p", [text("Before "), text("struck")]),
      text("cell"),
    ]);
  });
});
