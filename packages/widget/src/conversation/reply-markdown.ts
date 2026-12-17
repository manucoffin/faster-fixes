import type { Definition, Nodes, Parents } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";

/** What the panel draws for a Reply body: elements and text, never HTML. */
export type MarkdownNode =
  | { kind: "text"; value: string }
  | {
      kind: "element";
      tag: string;
      attributes?: Record<string, string>;
      children: MarkdownNode[];
    };

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

// Containers whose children are blocks, where a text needs a paragraph.
const FLOW_CONTAINERS = new Set(["root", "blockquote", "listItem"]);

/** The Feedback page's rule: absolute http, https or mailto only. */
function isSafeUrl(url: string) {
  try {
    return SAFE_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

function text(value: string): MarkdownNode {
  return { kind: "text", value };
}

function element(
  tag: string,
  children: MarkdownNode[],
  attributes?: Record<string, string>,
): MarkdownNode {
  return attributes
    ? { kind: "element", tag, attributes, children }
    : { kind: "element", tag, children };
}

function link(url: string, children: MarkdownNode[]) {
  return isSafeUrl(url)
    ? [
        element("a", children, {
          href: url,
          target: "_blank",
          rel: "noopener noreferrer",
        }),
      ]
    : children;
}

function plainText(node: Nodes): string {
  if ("value" in node) return node.value;
  if ("children" in node) return node.children.map(plainText).join("");
  return "";
}

function collectDefinitions(
  node: Nodes,
  definitions: Map<string, Definition>,
): Map<string, Definition> {
  if (node.type === "definition") definitions.set(node.identifier, node);
  if ("children" in node) {
    for (const child of node.children) collectDefinitions(child, definitions);
  }
  return definitions;
}

/**
 * Turns a Reply body into the nodes the panel draws, with the safe subset of
 * the Feedback page: CommonMark, raw HTML as the text it is, an image as a link
 * to its URL, links to http, https and mailto only, opened in a new tab
 * without a referrer. A node type this does not know is shown as its text.
 */
export function describeReplyMarkdown(body: string) {
  return describeMarkdownTree(fromMarkdown(body));
}

/** The rule of {@link describeReplyMarkdown} on a tree already parsed. */
export function describeMarkdownTree(tree: Nodes): MarkdownNode[] {
  const definitions = collectDefinitions(tree, new Map());

  const children = (parent: Parents, tight = false) =>
    parent.children.flatMap((child) =>
      // Raw HTML among blocks reads as a paragraph of its text, as on the Feedback page.
      child.type === "html" && FLOW_CONTAINERS.has(parent.type)
        ? describe(
            {
              type: "paragraph",
              children: [{ type: "text", value: child.value }],
            },
            tight,
          )
        : describe(child, tight),
    );

  function image(url: string, alt: string) {
    return link(url, [text(alt || url)]);
  }

  function describe(node: Nodes, tight = false): MarkdownNode[] {
    switch (node.type) {
      case "root":
        return children(node);
      case "text":
      case "html":
        return [text(node.value)];
      case "paragraph":
        // A tight list item shows its text without a paragraph, as on the Feedback page.
        return tight ? children(node) : [element("p", children(node))];
      case "heading":
        return [element(`h${node.depth}`, children(node))];
      case "emphasis":
        return [element("em", children(node))];
      case "strong":
        return [element("strong", children(node))];
      case "inlineCode":
        return [element("code", [text(node.value)])];
      case "code":
        return [
          element("pre", [
            element("code", node.value ? [text(`${node.value}\n`)] : []),
          ]),
        ];
      case "blockquote":
        return [element("blockquote", children(node))];
      case "list": {
        const start = node.start ?? 1;
        const loose =
          node.spread === true || node.children.some((item) => item.spread);
        const items = node.children.flatMap((item) => describe(item, !loose));
        return [
          node.ordered
            ? element(
                "ol",
                items,
                start === 1 ? undefined : { start: String(start) },
              )
            : element("ul", items),
        ];
      }
      case "listItem":
        return [element("li", children(node, tight))];
      case "thematicBreak":
        return [element("hr", [])];
      case "break":
        return [element("br", [])];
      case "link":
        return link(node.url, children(node));
      case "linkReference": {
        const definition = definitions.get(node.identifier);
        return definition
          ? link(definition.url, children(node))
          : children(node);
      }
      case "image":
        return image(node.url, node.alt ?? "");
      case "imageReference": {
        const definition = definitions.get(node.identifier);
        return definition
          ? image(definition.url, node.alt ?? "")
          : [text(node.alt ?? "")];
      }
      case "definition":
        return [];
      default: {
        const value = plainText(node);
        return value ? [text(value)] : [];
      }
    }
  }

  return describe(tree);
}

/** Builds the DOM of described nodes with DOM calls, so Trusted Types never intervene. */
export function buildMarkdownNodes(
  document: Document,
  nodes: readonly MarkdownNode[],
): Node[] {
  return nodes.map((node) => {
    if (node.kind === "text") return document.createTextNode(node.value);
    const created = document.createElement(node.tag);
    for (const [name, value] of Object.entries(node.attributes ?? {})) {
      created.setAttribute(name, value);
    }
    created.append(...buildMarkdownNodes(document, node.children));
    return created;
  });
}
