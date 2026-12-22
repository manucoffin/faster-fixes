import { describe, expect, it } from "vitest";
import {
  type BoardFilters,
  countAwaitingReply,
  listBoardFilterChips,
  matchesBoardFilters,
  NO_BOARD_FILTERS,
  parseBoardFilters,
  resolveBoardFilters,
  serializeBoardFilters,
  toggleInList,
} from "./board-filters";

const today = "2026-12-16";
const context = { today, currentMemberId: "member-me" };

type Item = Parameters<typeof matchesBoardFilters>[0];

function feedback(overrides: Partial<Item> = {}): Item {
  return {
    status: "new",
    awaitingReplySince: null,
    assignee: null,
    priority: null,
    dueDate: null,
    labels: [],
    ...overrides,
  };
}

function filters(overrides: Partial<BoardFilters>): BoardFilters {
  return { ...NO_BOARD_FILTERS, ...overrides };
}

function matches(item: Item, applied: Partial<BoardFilters>) {
  return matchesBoardFilters(item, filters(applied), context);
}

const NO_PARAMS = {
  awaitingReply: null,
  assignee: null,
  due: null,
  priority: null,
  label: null,
};

describe("matchesBoardFilters", () => {
  it("lets every Feedback through with no filter", () => {
    expect(matches(feedback(), {})).toBe(true);
  });

  it("keeps the Feedback Awaiting reply only", () => {
    expect(
      matches(feedback({ awaitingReplySince: new Date() }), {
        isAwaitingReplyOnly: true,
      }),
    ).toBe(true);
    expect(matches(feedback(), { isAwaitingReplyOnly: true })).toBe(false);
  });

  it("reads Assigned to me as the Member looking", () => {
    expect(
      matches(feedback({ assignee: { id: "member-me" } }), { assignee: "me" }),
    ).toBe(true);
    expect(
      matches(feedback({ assignee: { id: "member-2" } }), { assignee: "me" }),
    ).toBe(false);
    expect(matches(feedback(), { assignee: "me" })).toBe(false);
  });

  it("keeps the Feedback nobody took under Unassigned", () => {
    expect(matches(feedback(), { assignee: "none" })).toBe(true);
    expect(
      matches(feedback({ assignee: { id: "member-2" } }), {
        assignee: "none",
      }),
    ).toBe(false);
  });

  it("keeps the Feedback of one Member", () => {
    expect(
      matches(feedback({ assignee: { id: "member-2" } }), {
        assignee: "member-2",
      }),
    ).toBe(true);
    expect(
      matches(feedback({ assignee: { id: "member-me" } }), {
        assignee: "member-2",
      }),
    ).toBe(false);
  });

  it("keeps the overdue Feedback, finished work aside", () => {
    expect(
      matches(feedback({ dueDate: "2026-12-15" }), { due: "overdue" }),
    ).toBe(true);
    expect(matches(feedback({ dueDate: today }), { due: "overdue" })).toBe(
      false,
    );
    expect(
      matches(feedback({ dueDate: "2026-12-01", status: "resolved" }), {
        due: "overdue",
      }),
    ).toBe(false);
    expect(matches(feedback(), { due: "overdue" })).toBe(false);
  });

  it("keeps the next 7 days from today to the seventh day after, both included", () => {
    const due = "next-7-days" as const;
    expect(matches(feedback({ dueDate: today }), { due })).toBe(true);
    expect(matches(feedback({ dueDate: "2026-12-23" }), { due })).toBe(true);
    expect(matches(feedback({ dueDate: "2026-12-24" }), { due })).toBe(false);
    expect(matches(feedback({ dueDate: "2026-12-15" }), { due })).toBe(false);
    expect(matches(feedback(), { due })).toBe(false);
  });

  it("leaves Resolved Feedback out of the next 7 days", () => {
    expect(
      matches(feedback({ dueDate: "2026-12-18", status: "resolved" }), {
        due: "next-7-days",
      }),
    ).toBe(false);
  });

  it("crosses a month and a year in the next 7 days", () => {
    expect(
      matchesBoardFilters(
        feedback({ dueDate: "2027-01-03" }),
        filters({ due: "next-7-days" }),
        { ...context, today: "2026-12-28" },
      ),
    ).toBe(true);
  });

  it("keeps any of the Priorities given, No priority included", () => {
    const priorities = ["high" as const, "none" as const];
    expect(matches(feedback({ priority: "high" }), { priorities })).toBe(true);
    expect(matches(feedback(), { priorities })).toBe(true);
    expect(matches(feedback({ priority: "low" }), { priorities })).toBe(false);
  });

  it("requires every Label given", () => {
    const labelIds = ["bug", "checkout"];
    expect(
      matches(
        feedback({
          labels: [{ id: "checkout" }, { id: "copy" }, { id: "bug" }],
        }),
        { labelIds },
      ),
    ).toBe(true);
    expect(matches(feedback({ labels: [{ id: "bug" }] }), { labelIds })).toBe(
      false,
    );
  });

  it("combines the filters, each one required", () => {
    const applied = {
      assignee: "me",
      priorities: ["urgent" as const],
      labelIds: ["bug"],
      due: "overdue" as const,
    };
    const match = feedback({
      assignee: { id: "member-me" },
      priority: "urgent",
      labels: [{ id: "bug" }],
      dueDate: "2026-12-10",
    });
    expect(matches(match, applied)).toBe(true);
    expect(matches({ ...match, priority: "high" }, applied)).toBe(false);
    expect(matches({ ...match, labels: [] }, applied)).toBe(false);
    expect(matches({ ...match, dueDate: "2026-12-20" }, applied)).toBe(false);
    expect(matches({ ...match, assignee: null }, applied)).toBe(false);
  });
});

describe("parseBoardFilters", () => {
  it("has no filter in an address without one", () => {
    expect(parseBoardFilters(NO_PARAMS)).toEqual(NO_BOARD_FILTERS);
  });

  it("reads every filter of an address", () => {
    expect(
      parseBoardFilters({
        awaitingReply: "true",
        assignee: "me",
        due: "next-7-days",
        priority: "none,urgent",
        label: "bug,checkout",
      }),
    ).toEqual({
      isAwaitingReplyOnly: true,
      assignee: "me",
      due: "next-7-days",
      priorities: ["urgent", "none"],
      labelIds: ["bug", "checkout"],
    });
  });

  it("leaves out a due date or a Priority it does not know", () => {
    expect(
      parseBoardFilters({
        ...NO_PARAMS,
        due: "yesterday",
        priority: "high,critical,,high",
      }),
    ).toEqual({ ...NO_BOARD_FILTERS, priorities: ["high"] });
  });

  it("counts a repeated Label once", () => {
    expect(
      parseBoardFilters({ ...NO_PARAMS, label: "bug,bug, copy" }).labelIds,
    ).toEqual(["bug", "copy"]);
  });

  it("round-trips through the address", () => {
    const applied = filters({
      isAwaitingReplyOnly: true,
      assignee: "none",
      due: "overdue",
      priorities: ["high", "low"],
      labelIds: ["bug"],
    });
    expect(parseBoardFilters(serializeBoardFilters(applied))).toEqual(applied);
  });

  it("keeps an inactive filter out of the address", () => {
    expect(serializeBoardFilters(NO_BOARD_FILTERS)).toEqual(NO_PARAMS);
  });
});

describe("resolveBoardFilters", () => {
  const options = {
    currentMemberId: "member-me",
    memberIds: ["member-me", "member-2"],
    labelIds: ["bug", "copy"],
  };

  it("ignores a Label that no longer exists", () => {
    expect(
      resolveBoardFilters(filters({ labelIds: ["bug", "deleted"] }), options)
        .labelIds,
    ).toEqual(["bug"]);
  });

  it("ignores a Member who is no longer in the Organization", () => {
    expect(
      resolveBoardFilters(filters({ assignee: "member-gone" }), options)
        .assignee,
    ).toBeNull();
  });

  it("keeps Assigned to me and Unassigned", () => {
    expect(
      resolveBoardFilters(filters({ assignee: "me" }), options).assignee,
    ).toBe("me");
    expect(
      resolveBoardFilters(filters({ assignee: "none" }), options).assignee,
    ).toBe("none");
  });

  it("ignores Assigned to me until the Member looking is known", () => {
    expect(
      resolveBoardFilters(filters({ assignee: "me" }), {
        ...options,
        currentMemberId: null,
      }).assignee,
    ).toBeNull();
  });

  it("keeps every id while the lists are not loaded", () => {
    const applied = filters({ assignee: "member-x", labelIds: ["label-x"] });
    expect(
      resolveBoardFilters(applied, {
        currentMemberId: null,
        memberIds: null,
        labelIds: null,
      }),
    ).toEqual(applied);
  });
});

describe("listBoardFilterChips", () => {
  const names = {
    members: [{ id: "member-2", name: "Priya Nair" }],
    labels: [
      { id: "bug", name: "Bug", color: "red" },
      { id: "copy", name: "Copy", color: "blue" },
    ],
  };

  it("has no chip with no filter", () => {
    expect(listBoardFilterChips(NO_BOARD_FILTERS, names)).toEqual([]);
  });

  it("gives one chip per value, in the order of the popover", () => {
    const chips = listBoardFilterChips(
      filters({
        isAwaitingReplyOnly: true,
        assignee: "member-2",
        due: "next-7-days",
        priorities: ["urgent", "none"],
        labelIds: ["bug", "copy"],
      }),
      names,
    );
    expect(chips.map(({ field, value }) => [field, value])).toEqual([
      ["Awaiting reply", null],
      ["Assignee", "Priya Nair"],
      ["Due date", "Due in the next 7 days"],
      ["Priority", "Urgent"],
      ["Priority", "No priority"],
      ["Label", "Bug"],
      ["Label", "Copy"],
    ]);
    expect(chips.find((c) => c.key === "label:bug")?.labelColor).toBe("red");
  });

  it("names Assigned to me and Unassigned", () => {
    expect(
      listBoardFilterChips(filters({ assignee: "me" }), names)[0]?.value,
    ).toBe("Me");
    expect(
      listBoardFilterChips(filters({ assignee: "none" }), names)[0]?.value,
    ).toBe("Unassigned");
  });

  it("removes only its own value", () => {
    const applied = filters({
      priorities: ["high", "low"],
      labelIds: ["bug"],
    });
    const highChip = listBoardFilterChips(applied, names).find(
      (chip) => chip.key === "priority:high",
    );
    expect(highChip?.without).toEqual({ ...applied, priorities: ["low"] });
  });
});

describe("toggleInList", () => {
  it("adds a missing value and removes a present one", () => {
    expect(toggleInList(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleInList(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("countAwaitingReply", () => {
  const since = new Date("2026-12-15T12:00:00Z");
  const items = [
    feedback({ awaitingReplySince: since, priority: "urgent" }),
    feedback({ awaitingReplySince: since, status: "in_progress" }),
    feedback({ awaitingReplySince: since, status: "archived" }),
    feedback(),
  ];

  it("counts the same whether or not its own filter is on", () => {
    expect(countAwaitingReply(items, filters({}), context)).toBe(2);
    expect(
      countAwaitingReply(
        items,
        filters({ isAwaitingReplyOnly: true }),
        context,
      ),
    ).toBe(2);
  });

  it("counts under the other filters", () => {
    expect(
      countAwaitingReply(items, filters({ priorities: ["urgent"] }), context),
    ).toBe(1);
  });
});
