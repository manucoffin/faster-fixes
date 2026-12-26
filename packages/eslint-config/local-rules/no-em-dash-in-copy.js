// The house style has no em dash in user-facing text. A comment is exempt: it
// reaches nobody but the next developer.
//
// Internal strings are checked on purpose: a string literal is copy until
// proven otherwise, and an internal one has no use for the character either.
//
// ESLint cannot parse MDX: `src/mdx-no-em-dash.test.ts` covers those files.
//
// The pattern is built from a code point so that this file does not carry the
// character it bans.

const EM_DASH_RE = new RegExp(String.fromCodePoint(0x2014));

export const noEmDashInCopyRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "User-facing text uses a comma, a colon or a period rather than an em dash.",
    },
    schema: [],
    messages: {
      emDash:
        "User-facing text carries an em dash. Replace it with a comma, a colon or a period, whichever reads correctly in the sentence. A comment is not user-facing and may keep one.",
    },
  },
  create(context) {
    function reportIfEmDash(node, text) {
      if (typeof text !== "string") return;
      if (!EM_DASH_RE.test(text)) return;
      context.report({ node, messageId: "emDash" });
    }

    return {
      Literal(node) {
        reportIfEmDash(node, node.value);
      },
      JSXText(node) {
        reportIfEmDash(node, node.value);
      },
      // The cooked chunk, which is what the value of a string literal is too,
      // so that an escaped spelling of the character is read as the character.
      // It is `undefined` for an invalid escape sequence, and the raw text is
      // then the only thing there is to read.
      TemplateElement(node) {
        reportIfEmDash(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};
