import { describe, expect, it } from "vitest";
import {
  consoleRepeatLabel,
  diagnosticTrailLeftOutLine,
  pickDiagnosticStream,
  readDiagnosticTrailLeftOut,
} from "./diagnostic-trail-lines";

describe("readDiagnosticTrailLeftOut", () => {
  it("reads the counts the Trail carries", () => {
    expect(
      readDiagnosticTrailLeftOut({
        console: [],
        network: [],
        leftOut: { console: 30, network: 12 },
      }),
    ).toEqual({ console: 30, network: 12 });
  });

  it("answers none for a Trail without counts, and without a Trail", () => {
    expect(readDiagnosticTrailLeftOut({ console: [], network: [] })).toBeNull();
    expect(readDiagnosticTrailLeftOut(null)).toBeNull();
  });

  it("reads a malformed count as zero", () => {
    expect(
      readDiagnosticTrailLeftOut({ leftOut: { console: "3", network: -1 } }),
    ).toEqual({ console: 0, network: 0 });
  });
});

describe("diagnosticTrailLeftOutLine", () => {
  it("says the total and both streams", () => {
    expect(diagnosticTrailLeftOutLine({ console: 30, network: 12 })).toBe(
      "42 entries left out: 30 console, 12 network.",
    );
  });

  it("names the one stream that left entries out", () => {
    expect(diagnosticTrailLeftOutLine({ console: 30, network: 0 })).toBe(
      "30 console entries left out.",
    );
    expect(diagnosticTrailLeftOutLine({ console: 0, network: 1 })).toBe(
      "1 network entry left out.",
    );
  });

  it("says nothing when none was left out", () => {
    expect(diagnosticTrailLeftOutLine({ console: 0, network: 0 })).toBeNull();
    expect(diagnosticTrailLeftOutLine(null)).toBeNull();
    expect(diagnosticTrailLeftOutLine(undefined)).toBeNull();
  });
});

describe("consoleRepeatLabel", () => {
  it("labels an entry that repeated with its count", () => {
    expect(consoleRepeatLabel(12)).toBe("×12");
  });

  it("has no label for an entry that did not repeat", () => {
    expect(consoleRepeatLabel(undefined)).toBeNull();
    expect(consoleRepeatLabel(1)).toBeNull();
  });
});

describe("pickDiagnosticStream", () => {
  const log = { level: "log", message: "ready", timestamp: 1 } as const;
  const error = { level: "error", message: "boom", timestamp: 2 } as const;
  const request = (status: number) => ({
    method: "GET",
    url: "https://acme.com/api",
    status,
    duration: 12,
    timestamp: 3,
  });

  it("opens on the console when it holds an error", () => {
    expect(
      pickDiagnosticStream({ console: [log, error], network: [request(500)] }),
    ).toBe("console");
  });

  it("opens on the network when only a request failed", () => {
    expect(
      pickDiagnosticStream({ console: [log], network: [request(404)] }),
    ).toBe("network");
    expect(
      pickDiagnosticStream({ console: [log], network: [request(0)] }),
    ).toBe("network");
  });

  it("opens on the stream that holds anything when nothing failed", () => {
    expect(pickDiagnosticStream({ console: [], network: [request(200)] })).toBe(
      "network",
    );
    expect(
      pickDiagnosticStream({ console: [log], network: [request(200)] }),
    ).toBe("console");
    expect(pickDiagnosticStream({ console: [], network: [] })).toBe("console");
  });
});
