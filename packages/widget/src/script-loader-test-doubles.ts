type FakeScript = {
  src: string;
  async: boolean;
  nonce: string;
  listeners: Record<string, () => void>;
  addEventListener: (type: string, listener: () => void) => void;
};

// Just enough of a document for the loader: it creates and appends scripts.
export function createFakeDocument() {
  const view: Record<string, unknown> = {};
  const appended: FakeScript[] = [];
  const document = {
    defaultView: view,
    createElement: () => {
      const script: FakeScript = {
        src: "",
        async: false,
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
  return {
    // eslint-disable-next-line local/no-restricted-patterns -- a partial fake cannot reach the real Document type
    document: document as unknown as Document,
    view,
    appended,
  };
}
