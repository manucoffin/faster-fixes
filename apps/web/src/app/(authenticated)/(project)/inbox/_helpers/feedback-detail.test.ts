import { describe, expect, it } from "vitest";
import {
  formatElementForCopy,
  formatPagePath,
  getCustomMetadataRows,
  getElementContext,
  getEnvironmentRows,
  getFeedbackDetailSections,
} from "./feedback-detail";

const baseFeedback = {
  selector: null,
  metadata: null,
  browserName: null,
  browserVersion: null,
  os: null,
  viewportWidth: null,
  viewportHeight: null,
};

describe("getElementContext", () => {
  it("splits the React component path into bare component names", () => {
    const element = getElementContext({
      ...baseFeedback,
      metadata: { reactComponentPath: "<App> <Layout> <SaveButton>" },
    });

    expect(element.components).toEqual(["App", "Layout", "SaveButton"]);
  });

  it("ignores metadata values that are not non-empty strings", () => {
    const element = getElementContext({
      ...baseFeedback,
      metadata: { elementDescription: "", sourceFile: 42 },
    });

    expect(element).toMatchObject({
      description: null,
      sourceFile: null,
      components: [],
      hasContext: false,
    });
  });

  it("has context when any of description, path or source file is known", () => {
    const element = getElementContext({
      ...baseFeedback,
      metadata: { sourceFile: "src/app/page.tsx:12:4" },
    });

    expect(element.hasContext).toBe(true);
  });
});

describe("getElementContext for an area Selection", () => {
  const areaFeedback = {
    ...baseFeedback,
    selector: "main > section.hero",
    metadata: {
      elementDescription: "section.hero",
      reactComponentPath: "<App> <Hero>",
      sourceFile: "src/hero.tsx",
      selection: {
        viewport: { width: 1280, height: 720 },
        area: { left: 320, top: 180, width: 640, height: 360 },
      },
    },
  };

  it("reads the area's size and its container as the element fields", () => {
    expect(getElementContext(areaFeedback)).toMatchObject({
      area: { width: 640, height: 360 },
      description: "section.hero",
      components: ["App", "Hero"],
      sourceFile: "src/hero.tsx",
      selector: "main > section.hero",
      hasContext: true,
    });
  });

  it("has context with no container details known", () => {
    const element = getElementContext({
      ...baseFeedback,
      metadata: { selection: areaFeedback.metadata.selection },
    });

    expect(element.hasContext).toBe(true);
  });

  it("copies the container labelled as inside, never as the element", () => {
    expect(formatElementForCopy(getElementContext(areaFeedback))).toBe(
      [
        "Area: 640×360",
        "Inside: section.hero",
        "Source file: src/hero.tsx",
        "Component tree: <App> <Hero>",
        "DOM selector: main > section.hero",
      ].join("\n"),
    );
  });

  it("has no area for an element Selection", () => {
    expect(getElementContext(baseFeedback).area).toBeNull();
  });
});

describe("formatElementForCopy", () => {
  it("lists only the known fields, one per line", () => {
    const element = getElementContext({
      ...baseFeedback,
      selector: "#save",
      metadata: {
        elementDescription: 'button "Save"',
        reactComponentPath: "<App> <SaveButton>",
      },
    });

    expect(formatElementForCopy(element)).toBe(
      [
        'Element: button "Save"',
        "Component tree: <App> <SaveButton>",
        "DOM selector: #save",
      ].join("\n"),
    );
  });
});

describe("formatPagePath", () => {
  it("keeps the host and path, dropping protocol and query", () => {
    expect(formatPagePath("https://acme.com/pricing?ref=x")).toBe(
      "acme.com/pricing",
    );
  });

  it("shows the bare host for the root page", () => {
    expect(formatPagePath("https://acme.com/")).toBe("acme.com");
  });

  it("falls back to the raw value when it is not a URL", () => {
    expect(formatPagePath("not a url")).toBe("not a url");
  });
});

describe("getEnvironmentRows", () => {
  it("lists the browser with its version, the OS and the viewport", () => {
    expect(
      getEnvironmentRows({
        ...baseFeedback,
        browserName: "Chrome",
        browserVersion: "128",
        os: "macOS",
        viewportWidth: 1440,
        viewportHeight: 900,
      }),
    ).toEqual([
      { key: "Browser", value: "Chrome 128" },
      { key: "System", value: "macOS" },
      { key: "Viewport", value: "1440×900" },
    ]);
  });

  it("keeps only an unknown browser when nothing was captured", () => {
    expect(getEnvironmentRows(baseFeedback)).toEqual([
      { key: "Browser", value: "Unknown" },
    ]);
  });
});

describe("getCustomMetadataRows", () => {
  it("keeps the declared order and formats each primitive", () => {
    expect(
      getCustomMetadataRows({
        userId: "user_42",
        seats: 3,
        beta: true,
        trial: false,
        plan: null,
      }),
    ).toEqual([
      { key: "userId", value: "user_42" },
      { key: "seats", value: "3" },
      { key: "beta", value: "true" },
      { key: "trial", value: "false" },
      { key: "plan", value: "null" },
    ]);
  });

  it("yields no rows for a null column", () => {
    expect(getCustomMetadataRows(null)).toEqual([]);
  });
});

describe("getFeedbackDetailSections", () => {
  it("shows every page section and no Video line for a page Feedback", () => {
    expect(
      getFeedbackDetailSections({
        ...baseFeedback,
        pageUrl: "https://example.com/pricing",
        videoId: null,
      }),
    ).toEqual({
      page: true,
      video: false,
      elementContext: true,
      environment: true,
      customMetadata: true,
      diagnostics: true,
    });
  });

  it("keeps Environment for a video Feedback that captured some of it", () => {
    expect(
      getFeedbackDetailSections({
        ...baseFeedback,
        browserName: "Firefox",
        pageUrl: null,
        videoId: "video_1",
      }),
    ).toEqual({
      page: false,
      video: true,
      elementContext: false,
      environment: true,
      customMetadata: false,
      diagnostics: false,
    });
  });

  it("drops Environment for a video Feedback that captured none of it", () => {
    expect(
      getFeedbackDetailSections({
        ...baseFeedback,
        pageUrl: null,
        videoId: "video_1",
      }),
    ).toEqual({
      page: false,
      video: true,
      elementContext: false,
      environment: false,
      customMetadata: false,
      diagnostics: false,
    });
  });
});
