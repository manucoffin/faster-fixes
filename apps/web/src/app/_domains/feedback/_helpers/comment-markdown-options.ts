import type { Options } from "react-markdown";

// The few fields of an mdast or hast node these plugins read. The node type
// packages are transitive dependencies of react-markdown, not of the app.
type TreeNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: TreeNode[];
};

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

// Containers whose children are blocks, where a text node needs a paragraph.
const FLOW_CONTAINERS = new Set(["root", "blockquote", "listItem"]);

/** Whether a Comment may link to this URL: absolute http, https or mailto only. */
export function isSafeCommentUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    return SAFE_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** Shows raw HTML of the source as the text it is, never as HTML. */
function remarkRawHtmlAsText() {
  return (tree: TreeNode) => {
    const visit = (parent: TreeNode) => {
      parent.children = parent.children?.map((child) => {
        if (child.type !== "html") {
          visit(child);
          return child;
        }
        const text: TreeNode = { type: "text", value: child.value ?? "" };
        return FLOW_CONTAINERS.has(parent.type)
          ? { type: "paragraph", children: [text] }
          : text;
      });
    };
    visit(tree);
  };
}

function textNode(value: string): TreeNode {
  return { type: "text", value };
}

function externalLink(href: string, children: TreeNode[]): TreeNode {
  return {
    type: "element",
    tagName: "a",
    properties: { href, target: "_blank", rel: ["noopener", "noreferrer"] },
    children,
  };
}

/**
 * Rewrites the HTML tree so it loads nothing and runs nothing: an image becomes
 * a link to its URL, a link to an unsafe URL becomes its text, and every other
 * link opens in a new tab without a referrer.
 */
function rehypeSafeCommentElements() {
  return (tree: TreeNode) => {
    const rewrite = (node: TreeNode): TreeNode[] => {
      if (node.type !== "element") {
        node.children = node.children?.flatMap(rewrite);
        return [node];
      }
      const properties = node.properties ?? {};
      if (node.tagName === "img") {
        const src = properties.src;
        const alt = typeof properties.alt === "string" ? properties.alt : "";
        const label = textNode(alt || (typeof src === "string" ? src : ""));
        return isSafeCommentUrl(src) ? [externalLink(src, [label])] : [label];
      }
      const children = node.children?.flatMap(rewrite) ?? [];
      if (node.tagName === "a") {
        return isSafeCommentUrl(properties.href)
          ? [externalLink(properties.href, children)]
          : children;
      }
      node.children = children;
      return [node];
    };
    tree.children = tree.children?.flatMap(rewrite);
  };
}

/**
 * The options of the one renderer of a Comment body, used by the inbox, the
 * Feedback page and the Share link page as `<Markdown {...options}>`: a safe
 * subset of Markdown with no raw HTML, no remote image and no unsafe link.
 */
export const commentMarkdownOptions = {
  remarkPlugins: [remarkRawHtmlAsText],
  rehypePlugins: [rehypeSafeCommentElements],
} satisfies Omit<Options, "children">;
