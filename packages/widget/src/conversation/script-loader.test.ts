import { describe, expect, it } from "vitest";

import {
  CONVERSATION_GLOBAL,
  createScriptConversationLoader,
} from "./script-loader.js";

type FakeScript = {
  src: string;
  nonce: string;
  listeners: Record<string, () => void>;
  addEventListener: (type: string, listener: () => void) => void;
};

// Just enough of a document for the loader: it creates and appends scripts.
function createFakeDocument() {
  const view: Record<string, unknown> = {};
  const appended: FakeScript[] = [];
  const document = {
    defaultView: view,
    createElement: () => {
      const script: FakeScript = {
        src: "",
        nonce: "",
        listeners: {},
        addEventListener(type, listener) {
          script.listeners[type] = listener;
        },
      };
      return script;
    },
    head: { appendChild: (script: FakeScript) => appended.push(script) },
  };
  return { document: document as unknown as Document, view, appended };
}

describe("createScriptConversationLoader", () => {
  it("inserts the conversation file at the script's exact version, with its nonce", () => {
    const { document, appended } = createFakeDocument();
    void createScriptConversationLoader(document, "1.7.0", "n0nce")();

    expect(appended).toHaveLength(1);
    expect(appended[0]).toMatchObject({
      src: "https://cdn.jsdelivr.net/npm/@fasterfixes/widget@1.7.0/dist/conversation.iife.js",
      nonce: "n0nce",
    });
  });

  it("resolves with the module the file put on its global", async () => {
    const { document, view, appended } = createFakeDocument();
    const module = { createConversationPanel: () => ({}) };
    const loading = createScriptConversationLoader(document, "1.7.0", "")();
    view[CONVERSATION_GLOBAL] = module;
    appended[0]?.listeners.load?.();

    await expect(loading).resolves.toBe(module);
  });

  it("resolves with null when the file is blocked, so the popover opens instead", async () => {
    const { document, appended } = createFakeDocument();
    const loading = createScriptConversationLoader(document, "1.7.0", "")();
    appended[0]?.listeners.error?.();

    await expect(loading).resolves.toBeNull();
  });

  it("resolves with null when the file loaded but left no usable module", async () => {
    const { document, view, appended } = createFakeDocument();
    const loading = createScriptConversationLoader(document, "1.7.0", "")();
    view[CONVERSATION_GLOBAL] = { createConversationPanel: "nope" };
    appended[0]?.listeners.load?.();

    await expect(loading).resolves.toBeNull();
  });

  it("requests the file once across calls", () => {
    const { document, appended } = createFakeDocument();
    const load = createScriptConversationLoader(document, "1.7.0", "");
    void load();
    void load();

    expect(appended).toHaveLength(1);
  });
});
