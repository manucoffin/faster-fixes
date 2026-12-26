import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { defineConfig } from "tsdown";

import packageJson from "./package.json" with { type: "json" };

// Footprint ceiling for the minified IIFE, checked on every build, so going
// over fails the pull request. Raise it deliberately, in its own commit, when a
// feature justifies the weight.
const IIFE_MAX_BYTES = 139_500;

// The same rule for the recorder file the script loads for Reviewers only.
const RECORDER_MAX_BYTES = 98_000;

// The same rule for the Attachments file the script loads the first time the
// paperclip is used: the picker's rules, the chips and the upload queue.
// Set from its first measured build, 6,684 bytes, plus a margin of about 10%.
const ATTACHMENTS_MAX_BYTES = 7_400;

// The same rule for the conversation file the script loads the first time the
// panel opens. The Markdown parser is most of its weight (about 88,000 bytes),
// and the comment form's tray is bundled here on purpose, rather than loaded as
// a second file on top of this one.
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
