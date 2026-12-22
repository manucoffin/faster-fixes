import { describe, expect, it } from "vitest";

import { createScriptModuleLoader } from "./script-module-loader.js";

type Listener = () => void;

function createFakeDocument({ refuseSrc = false } = {}) {
  const view: Record<string, unknown> = {};
  const scripts: {
    src: string;
    fire: (type: "load" | "error") => void;
  }[] = [];
  const document = {
    defaultView: view,
    head: { appendChild: () => {} },
    createElement() {
      const listeners = new Map<string, Listener>();
      let src = "";
      const script = {
        async: false,
        nonce: "",
        get src() {
          return src;
        },
        set src(value: string) {
          if (refuseSrc) {
            throw new TypeError(
              "This document requires 'TrustedScriptURL' assignment.",
            );
          }
          src = value;
        },
        addEventListener(type: string, listener: Listener) {
          listeners.set(type, listener);
        },
      };
      scripts.push({
        get src() {
          return src;
        },
        fire: (type) => listeners.get(type)?.(),
      });
      return script;
    },
  };
  return { document: document as unknown as Document, view, scripts };
}

const readModule = (view: Record<string, unknown> | null) =>
  (view?.module as string | undefined) ?? null;

describe("createScriptModuleLoader", () => {
  it("resolves to the module the file puts on the global", async () => {
    const { document, view, scripts } = createFakeDocument();
    const load = createScriptModuleLoader(document, "/file.js", "", readModule);

    const loaded = load();
    view.module = "conversation";
    scripts[0]?.fire("load");

    await expect(loaded).resolves.toBe("conversation");
  });

  it("resolves to null when the file fails to load", async () => {
    const { document, scripts } = createFakeDocument();
    const load = createScriptModuleLoader(document, "/file.js", "", readModule);

    const loaded = load();
    scripts[0]?.fire("error");

    await expect(loaded).resolves.toBeNull();
  });

  it("resolves to null when Trusted Types refuses the script URL", async () => {
    const { document } = createFakeDocument({ refuseSrc: true });
    const load = createScriptModuleLoader(document, "/file.js", "", readModule);

    await expect(load()).resolves.toBeNull();
  });

  it("requests the file once, however many times it is asked for", async () => {
    const { document, scripts } = createFakeDocument();
    const load = createScriptModuleLoader(document, "/file.js", "", readModule);

    const first = load();
    const second = load();
    scripts[0]?.fire("error");

    expect(second).toBe(first);
    expect(scripts).toHaveLength(1);
    await expect(load()).resolves.toBeNull();
  });
});
