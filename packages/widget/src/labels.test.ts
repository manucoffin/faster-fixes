import { DEFAULT_LABELS } from "@fasterfixes/core";
import type { Labels } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { resolveLabels } from "./labels.js";

describe("resolveLabels", () => {
  it("returns the complete default set without overrides", () => {
    expect(resolveLabels()).toEqual(DEFAULT_LABELS);
  });

  it("merges a partial override over the defaults", () => {
    const labels = resolveLabels({ submitButton: "Envoyer" });

    expect(labels.submitButton).toBe("Envoyer");
    expect(labels.cancelButton).toBe(DEFAULT_LABELS.cancelButton);
  });

  it("resolves every key to the kind of its default", () => {
    const labels = resolveLabels({ emptyList: "Aucun retour" });
    const { pinAriaLabel, recordingIncluded } = labels;

    for (const [key, value] of Object.entries(labels)) {
      expect(typeof value).toBe(
        typeof DEFAULT_LABELS[key as keyof typeof DEFAULT_LABELS],
      );
    }
    expect(pinAriaLabel("Broken link")).toBe("Feedback: Broken link");
    expect(recordingIncluded(3)).toBe(
      "Includes the last 3 seconds on this page.",
    );
  });

  it("uses an overridden Recording line", () => {
    const labels = resolveLabels({
      recordingIncluded: (seconds) =>
        `Inclut les ${seconds} dernières secondes.`,
    });

    expect(labels.recordingIncluded(12)).toBe(
      "Inclut les 12 dernières secondes.",
    );
  });

  it("uses overridden Attachment labels and keeps the others", () => {
    const labels = resolveLabels({
      attachFiles: "Joindre des fichiers",
      attachmentFailed: (name) => `${name} n'a pas pu être ajouté.`,
    });

    expect(labels.attachFiles).toBe("Joindre des fichiers");
    expect(labels.attachmentFailed("brief.pdf")).toBe(
      "brief.pdf n'a pas pu être ajouté.",
    );
    expect(labels.attachmentTypeRefused("setup.exe")).toBe(
      "setup.exe was not added. This file type is not supported.",
    );
  });

  it("ignores an Attachment label of the wrong kind", () => {
    const labels = resolveLabels({
      removeAttachment: "Retirer" as unknown as (name: string) => string,
    });

    expect(labels.removeAttachment("brief.pdf")).toBe("Remove brief.pdf");
  });

  it("uses overridden narrated Recording functions", () => {
    const labels = resolveLabels({
      narratedDuration: (seconds) => `${seconds} secondes`,
      narratedFallbackTitle: (duration) => `Enregistrement, ${duration}`,
    });

    expect(labels.narratedFallbackTitle(labels.narratedDuration(42))).toBe(
      "Enregistrement, 42 secondes",
    );
    expect(labels.narratedSending(42)).toBe(DEFAULT_LABELS.narratedSending(42));
  });

  it("uses an overridden pin aria-label pattern", () => {
    const labels = resolveLabels({
      pinAriaLabel: (excerpt) => `Retour : ${excerpt}`,
    });

    expect(labels.pinAriaLabel("Lien cassé")).toBe("Retour : Lien cassé");
  });

  it("keeps the default when an override is missing or of the wrong kind", () => {
    const labels = resolveLabels({
      submitButton: undefined,
      cancelButton: 42,
      pinAriaLabel: "Feedback",
    } as unknown as Partial<Labels>);

    expect(labels.submitButton).toBe(DEFAULT_LABELS.submitButton);
    expect(labels.cancelButton).toBe(DEFAULT_LABELS.cancelButton);
    expect(labels.pinAriaLabel).toBe(DEFAULT_LABELS.pinAriaLabel);
  });

  it("ignores keys outside the labels contract", () => {
    const labels = resolveLabels({ unknown: "x" } as Partial<Labels>);

    expect(labels).toEqual(DEFAULT_LABELS);
  });
});
