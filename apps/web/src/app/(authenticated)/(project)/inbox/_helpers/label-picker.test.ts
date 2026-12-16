import { describe, expect, it } from "vitest";

import { readLabelPicker } from "./label-picker";

const bug = { id: "label_bug", name: "Bug" };
const checkout = { id: "label_checkout", name: "Checkout" };
const copy = { id: "label_copy", name: "Copy" };
const labels = [bug, checkout, copy];

const numbered = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `label_${i}`,
    name: `Label ${i}`,
  }));

describe("readLabelPicker", () => {
  it("lists every Label and offers no creation before anything is typed", () => {
    const picker = readLabelPicker({ labels, selectedIds: [], search: "" });

    expect(picker.matches).toEqual(labels);
    expect(picker.createName).toBeNull();
  });

  it("finds the Labels whose name contains what was typed, whatever the case", () => {
    const picker = readLabelPicker({ labels, selectedIds: [], search: "CO" });

    expect(picker.matches).toEqual([copy]);
  });

  it("offers to create a name no Label has, trimmed and its spaces collapsed", () => {
    const picker = readLabelPicker({
      labels,
      selectedIds: [],
      search: "  Needs   copy ",
    });

    expect(picker.matches).toEqual([]);
    expect(picker.createName).toBe("Needs copy");
  });

  it("offers no creation for a name a Label has in another case", () => {
    const picker = readLabelPicker({ labels, selectedIds: [], search: "bug " });

    expect(picker.matches).toEqual([bug]);
    expect(picker.createName).toBeNull();
  });

  it("offers no creation for a name longer than 50 characters", () => {
    const picker = readLabelPicker({
      labels,
      selectedIds: [],
      search: "a".repeat(51),
    });

    expect(picker.createName).toBeNull();
  });

  it("closes the other Labels once the Feedback carries 10, and keeps its own open", () => {
    const ten = numbered(11);
    const picker = readLabelPicker({
      labels: ten,
      selectedIds: ten.slice(0, 10).map((label) => label.id),
      search: "new",
    });

    expect(picker.atFeedbackLimit).toBe(true);
    expect(picker.isDisabled("label_10")).toBe(true);
    expect(picker.isDisabled("label_0")).toBe(false);
    expect(picker.createName).toBeNull();
  });

  it("leaves every Label open below 10", () => {
    const picker = readLabelPicker({
      labels,
      selectedIds: ["label_bug"],
      search: "",
    });

    expect(picker.atFeedbackLimit).toBe(false);
    expect(picker.isDisabled("label_copy")).toBe(false);
  });

  it("offers no creation once the Organization holds 100 Labels", () => {
    const picker = readLabelPicker({
      labels: numbered(100),
      selectedIds: [],
      search: "Fresh",
    });

    expect(picker.atOrganizationLimit).toBe(true);
    expect(picker.createName).toBeNull();
  });
});
