import { describe, expect, it } from "vitest";
import { inMemoryStatusConvergence } from "./_in-memory-status-convergence";
import { updateStatus } from "./update-status";

describe("updateStatus", () => {
  it("writes the Status and announces each Feedback changed by a User", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new", b: "resolved" });

    await expect(
      updateStatus(
        { feedbackIds: ["a", "b"], status: "in_progress", actor: "user" },
        convergence,
      ),
    ).resolves.toEqual(["a", "b"]);

    expect(Object.fromEntries(convergence.statuses)).toEqual({
      a: "in_progress",
      b: "in_progress",
    });
    expect(convergence.events).toEqual([
      {
        feedbackId: "a",
        newStatus: "in_progress",
        previousStatus: "new",
        actor: "user",
      },
      {
        feedbackId: "b",
        newStatus: "in_progress",
        previousStatus: "resolved",
        actor: "user",
      },
    ]);
  });

  it("carries each Feedback's own previous Status in a bulk change", async () => {
    const convergence = inMemoryStatusConvergence({
      a: "new",
      b: "in_progress",
      c: "archived",
    });

    await updateStatus(
      { feedbackIds: ["a", "b", "c"], status: "resolved", actor: "user" },
      convergence,
    );

    expect(
      convergence.events.map(({ feedbackId, previousStatus }) => ({
        feedbackId,
        previousStatus,
      })),
    ).toEqual([
      { feedbackId: "a", previousStatus: "new" },
      { feedbackId: "b", previousStatus: "in_progress" },
      { feedbackId: "c", previousStatus: "archived" },
    ]);
  });

  it("still announces a User re-setting the Status a Feedback already has", async () => {
    const convergence = inMemoryStatusConvergence({ a: "resolved" });

    await expect(
      updateStatus(
        { feedbackIds: ["a"], status: "resolved", actor: "user" },
        convergence,
      ),
    ).resolves.toEqual(["a"]);

    expect(convergence.events).toEqual([
      {
        feedbackId: "a",
        newStatus: "resolved",
        previousStatus: "resolved",
        actor: "user",
      },
    ]);
  });

  it("writes nothing and announces nothing when the Agent sets the Status a Feedback already has", async () => {
    const convergence = inMemoryStatusConvergence({ a: "resolved", b: "new" });

    await expect(
      updateStatus(
        { feedbackIds: ["a", "b"], status: "resolved", actor: "agent" },
        convergence,
      ),
    ).resolves.toEqual(["b"]);

    expect(convergence.events).toEqual([
      {
        feedbackId: "b",
        newStatus: "resolved",
        previousStatus: "new",
        actor: "agent",
      },
    ]);
  });

  it("names the Tracker as origin of a change it drove", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new", b: "resolved" });

    await updateStatus(
      { feedbackIds: ["a", "b"], status: "resolved", actor: "jira" },
      convergence,
    );

    expect(convergence.statuses.get("a")).toBe("resolved");
    expect(convergence.events).toEqual([
      {
        feedbackId: "a",
        newStatus: "resolved",
        previousStatus: "new",
        origin: "jira",
        actor: "tracker",
      },
    ]);
  });

  it("records the driving Tracker's Issue link with the Status it wrote", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new" });
    const issueLink = {
      tracker: "github",
      id: "link_a",
      data: { issueState: "closed", mirroredStatus: "resolved" },
    } as const;

    await updateStatus(
      { feedbackIds: ["a"], status: "resolved", actor: "github", issueLink },
      convergence,
    );

    expect(convergence.statuses.get("a")).toBe("resolved");
    expect(convergence.issueLinks).toEqual([issueLink]);
  });

  it("still records the Issue link when a Tracker sets the Status a Feedback already has", async () => {
    const convergence = inMemoryStatusConvergence({ a: "resolved" });
    const issueLink = {
      tracker: "github",
      id: "link_a",
      data: { issueState: "closed", mirroredStatus: "resolved" },
    } as const;

    await expect(
      updateStatus(
        { feedbackIds: ["a"], status: "resolved", actor: "github", issueLink },
        convergence,
      ),
    ).resolves.toEqual([]);

    expect(convergence.issueLinks).toEqual([issueLink]);
    expect(convergence.events).toEqual([]);
  });

  it("leaves a Feedback no longer in the guarded Status untouched", async () => {
    const convergence = inMemoryStatusConvergence({
      archived: "archived",
      movedOn: "in_progress",
    });

    await expect(
      updateStatus(
        {
          feedbackIds: ["archived", "movedOn"],
          status: "new",
          onlyFrom: "archived",
          actor: "user",
        },
        convergence,
      ),
    ).resolves.toEqual(["archived"]);

    expect(Object.fromEntries(convergence.statuses)).toEqual({
      archived: "new",
      movedOn: "in_progress",
    });
    expect(convergence.events).toEqual([
      {
        feedbackId: "archived",
        newStatus: "new",
        previousStatus: "archived",
        actor: "user",
      },
    ]);
  });

  it("announces nothing when no Feedback is written", async () => {
    const convergence = inMemoryStatusConvergence();

    await expect(
      updateStatus(
        { feedbackIds: ["missing"], status: "new", actor: "user" },
        convergence,
      ),
    ).resolves.toEqual([]);
    expect(convergence.events).toEqual([]);
  });
});
