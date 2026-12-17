import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { defineConfig } from "tsdown";

import packageJson from "./package.json" with { type: "json" };

// Footprint ceiling for the minified IIFE, checked on every build (CI builds
// the packages in each job, so going over fails the pull request). Set from
// the first green 1.0.0 build, 86,764 bytes, plus a margin of about 10% so
// ordinary fixes fit. Raise it deliberately, in its own commit, when a
// feature justifies the weight. Raised to 100,000 when the script gained the
// loader of the recorder file, at 95,256 bytes, with room for the rest of
// Recording (compression, upload and the comment form's line). Raised to
// 105,000 for area Selection, at 100,346 bytes with the Pin redrawing the
// area, with room for the cursor hint. Raised to 119,000 for the narrated
// Recording, at 108,107 bytes with its 36 labels, the microphone control and
// the card before the start, with room for the pill and the send card, whose
// interface lives in the script while their logic lives in the recorder file.
// Raised to 121,000 once the whole flow was built, at 119,247 bytes with the
// focus the cards hand back and the pill's status for screen readers, with
// room for small fixes; the resume after a page load raises it again.
// Raised to 124,000 for the resume after a full page load, at 121,263 bytes
// with the unsent Recording's card that closes and the pages that take part
// without the offer, with room for the paused line and the stopped card.
// Raised to 126,000 for Attachments, at 125,616 bytes with the paperclip of
// the comment form, its labels, the picker's accepted list and the loader of
// the Attachments file, whose chips and uploads live in that file.
// Raised to 130,000 for the Pin popover's Attachments, at 128,937 bytes with
// the read-only and removable chips, their rules (moved from the Attachments
// file) and the size formatting, with room for small fixes.
// Raised to 132,000 for the conversation panel, at 131,230 bytes with the
// loader of the conversation file, the choice between the panel and the
// popover, and the panel's five labels; the panel itself lives in that file.
// Raised to 132,500 for Edit and Delete in the panel, at 132,052 bytes with
// the edit and the deletion shared by the popover and the panel, and the
// removable chips lent to the conversation file rather than carried twice.
// Raised to 135,000 for opening a Feedback from its link, at 134,130 bytes
// with what the link opens, the neutral line, its styles and its label, and
// the panel closing on a Feedback gone, with room for small fixes.
// Raised to 136,500 for the Widget shown to visitors of an Open origin, at
// 135,291 bytes with the visitor operation, the Reviewer creation, the
// identity read from the config and the list read without a token, with room
// for small fixes; the name field and the held files raise it again.
// Raised to 138,500 for the name a visitor gives with their first Feedback,
// at 137,563 bytes with the name field, the line on who reads, their four
// labels and styles, and the Reviewer created before the Feedback, with room
// for small fixes. The files a visitor's first Feedback holds until Submit fit
// under it, at 137,888 bytes.
// Raised to 139,500 for a narrated Recording sent as a first Feedback, at
// 138,941 bytes with the name field on the Recording's card, the Reviewer
// created before the Recording and the neutral line on its refusal, with room
// for small fixes.
const IIFE_MAX_BYTES = 139_500;

// The same rule for the recorder file the script loads for Reviewers only. Set
// from its first measured build, 74,581 bytes, plus a margin of about 10%.
// Raised to 86,000 for the narrated Recording's audio capture, at 78,073
// bytes, with room for the local store and the upload, which live there too.
// Raised to 92,000 for the narrated Recording's limits, at 86,387 bytes, with
// room for the Diagnostic Trail's budget, which lives there too.
// Raised to 95,000 for the resume after a full page load, at 92,556 bytes
// with the stop-and-send floor, with room for the upload that resumes, the
// limits and the Trail across pages, the other tabs and the paused line.
// Raised to 98,000 for Safari's back/forward cache, at 95,114 bytes with the
// voice asked for again on a restored page, with room for the Diagnostic
// Trail across page loads.
const RECORDER_MAX_BYTES = 98_000;

// The same rule for the Attachments file the script loads the first time the
// paperclip is used: the picker's rules, the chips and the upload queue.
// Set from its first measured build, 6,684 bytes, plus a margin of about 10%.
const ATTACHMENTS_MAX_BYTES = 7_400;

// The same rule for the conversation file the script loads the first time
// the panel of the Reviewer's own Feedback opens. Set from its first measured
// build, 5,894 bytes, plus a margin of about 10%. Raised to 9,000 for the
// Replies under the card, at 8,214 bytes with their bubbles, their status
// lines and their styles. Raised to 11,200 for the reply field, at 10,181
// bytes with the field, "Send reply", the unsent text kept per Feedback and
// the failed line. Raised to 14,500 for Edit and Delete in the card, at
// 13,240 bytes with the edit, the confirmation and their rules. Raised to
// 112,000 for the Replies in Markdown, at 101,575 bytes with the parser behind
// the web app's renderer (micromark and its table of named character
// references, about 88,000 bytes) and the nodes built without `innerHTML`.
// The file loads only when a Reviewer opens the panel. Raised to 118,000 for
// the files of a Reply, at 114,761 bytes with the comment form's tray (its
// picker rules, resizing and uploads, about 5,000 bytes, bundled here rather
// than loaded as a second file on top of this one) presented as tiles, their
// styles, the "+" tile and the drop, with room for the panel's placement at
// every position and on a phone.
const CONVERSATION_MAX_BYTES = 118_000;

// The Markdown parser of a Reply, bundled into both builds rather than left to
// the site's bundler: its entity decoder's browser build writes `innerHTML`,
// which a site enforcing Trusted Types refuses. The alias picks its build with
// a table of entities instead, so both builds read a body like the web app.
const MARKDOWN_PARSER = [
  "mdast-util-from-markdown",
  /^micromark/,
  /^mdast-util-/,
  "decode-named-character-reference",
  "character-entities",
  "unist-util-stringify-position",
  "devlop",
];
const MARKDOWN_ALIAS = {
  "decode-named-character-reference": createRequire(
    join(realpathSync("node_modules/mdast-util-from-markdown"), "package.json"),
  ).resolve("decode-named-character-reference"),
};

function checkCeiling(outDir: string, fileName: string, maxBytes: number) {
  const file = readFileSync(join(outDir, fileName));
  console.log(
    `[widget] ${fileName}: ${file.byteLength} bytes minified, ${gzipSync(file).byteLength} bytes gzip, ceiling ${maxBytes}`,
  );
  if (file.byteLength > maxBytes) {
    throw new Error(
      `[widget] ${fileName} is ${file.byteLength} bytes minified, above the ${maxBytes} byte ceiling in tsdown.config.ts.`,
    );
  }
}

export default defineConfig([
  {
    entry: ["./src/index.ts", "./src/internal.ts", "./src/testing.ts"],
    format: "esm",
    dts: true,
    clean: true,
    platform: "browser",
    deps: { alwaysBundle: MARKDOWN_PARSER },
    alias: MARKDOWN_ALIAS,
  },
  {
    // The script embed: one self-contained file served from the CDN as
    // `dist/widget.iife.js`. A dependency left out here becomes an undefined
    // global and the script throws on load.
    entry: { widget: "./src/script.ts" },
    format: "iife",
    dts: false,
    clean: false,
    minify: true,
    platform: "browser",
    // The script loads the recorder file at this exact version from the CDN.
    define: { __WIDGET_VERSION__: JSON.stringify(packageJson.version) },
    deps: {
      alwaysBundle: [
        "@fasterfixes/core",
        "@floating-ui/dom",
        "modern-screenshot",
      ],
    },
    onSuccess(config) {
      checkCeiling(config.outDir, "widget.iife.js", IIFE_MAX_BYTES);
    },
  },
  {
    // The recorder file, `dist/recorder.iife.js`, which the script inserts for
    // a Reviewer only. A framework Embed reaches the same code through the ESM
    // build's dynamic `import()` instead.
    entry: { recorder: "./src/recorder/script.ts" },
    format: "iife",
    dts: false,
    clean: false,
    minify: true,
    platform: "browser",
    deps: { alwaysBundle: ["@rrweb/record"] },
    onSuccess(config) {
      checkCeiling(config.outDir, "recorder.iife.js", RECORDER_MAX_BYTES);
    },
  },
  {
    // The Attachments file, `dist/attachments.iife.js`, which the script
    // inserts the first time the paperclip is used. A framework Embed reaches
    // the same code through the ESM build's dynamic `import()` instead.
    entry: { attachments: "./src/attachments/script.ts" },
    format: "iife",
    dts: false,
    clean: false,
    minify: true,
    platform: "browser",
    deps: { alwaysBundle: ["@fasterfixes/core"] },
    onSuccess(config) {
      checkCeiling(config.outDir, "attachments.iife.js", ATTACHMENTS_MAX_BYTES);
    },
  },
  {
    // The conversation file, `dist/conversation.iife.js`, which the script
    // inserts the first time the panel opens. A framework Embed reaches the
    // same code through the ESM build's dynamic `import()` instead.
    entry: { conversation: "./src/conversation/script.ts" },
    format: "iife",
    dts: false,
    clean: false,
    minify: true,
    platform: "browser",
    deps: { alwaysBundle: ["@fasterfixes/core", ...MARKDOWN_PARSER] },
    alias: MARKDOWN_ALIAS,
    onSuccess(config) {
      checkCeiling(
        config.outDir,
        "conversation.iife.js",
        CONVERSATION_MAX_BYTES,
      );
    },
  },
]);
