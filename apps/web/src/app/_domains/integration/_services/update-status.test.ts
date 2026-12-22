import { describe, expect, it } from "vitest";
import { inMemoryStatusConvergence } from "./_in-memory-status-convergence";
import { updateStatus, type StatusActor } from "./update-status";

const USER: StatusActor = { kind: "user", userId: "user_1" };
const API: StatusActor = { kind: "api", apiTokenId: "token_1" };

describe("updateStatus", () => {
  it("writes the Status and announces each Feedback changed by a User", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new", b: "resolved" });

    await expect(
      updateStatus(
        { feedbackIds: ["a", "b"], status: "in_progress", actor: USER },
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
        changedBy: { kind: "user", userId: "user_1", name: "user_1" },
      },
      {
        feedbackId: "b",
        newStatus: "in_progress",
        previousStatus: "resolved",
        actor: "user",
        changedBy: { kind: "user", userId: "user_1", name: "user_1" },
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
      { feedbackIds: ["a", "b", "c"], status: "resolved", actor: USER },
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
        { feedbackIds: ["a"], status: "resolved", actor: USER },
        convergence,
      ),
    ).resolves.toEqual(["a"]);

    expect(convergence.events).toEqual([
      {
        feedbackId: "a",
        newStatus: "resolved",
        previousStatus: "resolved",
        actor: "user",
        changedBy: { kind: "user", userId: "user_1", name: "user_1" },
      },
    ]);
  });

  it("writes nothing and announces nothing when an API token sets the Status a Feedback already has", async () => {
    const convergence = inMemoryStatusConvergence({ a: "resolved", b: "new" });

    await expect(
      updateStatus(
        { feedbackIds: ["a", "b"], status: "resolved", actor: API },
        convergence,
      ),
    ).resolves.toEqual(["b"]);

    expect(convergence.events).toEqual([
      {
        feedbackId: "b",
        newStatus: "resolved",
        previousStatus: "new",
        actor: "agent",
        changedBy: { kind: "api", apiTokenId: "token_1", name: "token_1" },
      },
    ]);
  });

  it("carries the full Actor with the name it has at the change", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new" }, [], {
      actorNames: { token_1: "Release bot" },
    });

    await updateStatus(
      { feedbackIds: ["a"], status: "archived", actor: API },
      convergence,
    );

    expect(convergence.events.map(({ changedBy }) => changedBy)).toEqual([
      { kind: "api", apiTokenId: "token_1", name: "Release bot" },
    ]);
  });

  it("names the Tracker as origin of a change it drove", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new", b: "resolved" });

    await updateStatus(
      {
        feedbackIds: ["a", "b"],
        status: "resolved",
        actor: { kind: "tracker", tracker: "jira" },
      },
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
        changedBy: { kind: "tracker", tracker: "jira", name: "Jira" },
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
      {
        feedbackIds: ["a"],
        status: "resolved",
        actor: { kind: "tracker", tracker: "github" },
        issueLink,
      },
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
        {
          feedbackIds: ["a"],
          status: "resolved",
          actor: { kind: "tracker", tracker: "github" },
          issueLink,
        },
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
          actor: USER,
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
        changedBy: { kind: "user", userId: "user_1", name: "user_1" },
      },
    ]);
  });

  it("announces nothing when no Feedback is written", async () => {
    const convergence = inMemoryStatusConvergence();

    await expect(
      updateStatus(
        { feedbackIds: ["missing"], status: "new", actor: USER },
        convergence,
      ),
    ).resolves.toEqual([]);
    expect(convergence.events).toEqual([]);
  });

  it("hands the Actor to the store with the write", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new" });

    await updateStatus(
      { feedbackIds: ["a"], status: "resolved", actor: API },
      convergence,
    );
    await updateStatus(
      {
        feedbackIds: ["a"],
        status: "new",
        actor: { kind: "tracker", tracker: "linear" },
      },
      convergence,
    );

    expect(convergence.actors).toEqual([
      API,
      { kind: "tracker", tracker: "linear" },
    ]);
  });

  it("records one Activity entry per Feedback changed, with its Actor and both Statuses", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new", b: "archived" });

    await updateStatus(
      { feedbackIds: ["a", "b"], status: "resolved", actor: USER },
      convergence,
    );

    expect(convergence.activityEntries).toEqual([
      {
        feedbackId: "a",
        type: "feedback.status_changed",
        data: { previousStatus: "new", newStatus: "resolved" },
        actor: USER,
      },
      {
        feedbackId: "b",
        type: "feedback.status_changed",
        data: { previousStatus: "archived", newStatus: "resolved" },
        actor: USER,
      },
    ]);
  });

  it("records no Activity entry when a User re-sets the Status a Feedback already has", async () => {
    const convergence = inMemoryStatusConvergence({ a: "resolved", b: "new" });

    await updateStatus(
      { feedbackIds: ["a", "b"], status: "resolved", actor: USER },
      convergence,
    );

    expect(
      convergence.activityEntries.map(({ feedbackId }) => feedbackId),
    ).toEqual(["b"]);
  });

  it("records the API token and the Tracker as the Actor of their changes", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new", b: "new" });
    const tracker: StatusActor = { kind: "tracker", tracker: "linear" };

    await updateStatus(
      { feedbackIds: ["a"], status: "in_progress", actor: API },
      convergence,
    );
    await updateStatus(
      { feedbackIds: ["b"], status: "resolved", actor: tracker },
      convergence,
    );

    expect(
      convergence.activityEntries.map(({ feedbackId, actor }) => ({
        feedbackId,
        actor,
      })),
    ).toEqual([
      { feedbackId: "a", actor: API },
      { feedbackId: "b", actor: tracker },
    ]);
  });

  it("records no Activity entry for a Feedback the guarded write skipped", async () => {
    const convergence = inMemoryStatusConvergence({ a: "new" });

    await updateStatus(
      {
        feedbackIds: ["a"],
        status: "new",
        onlyFrom: "archived",
        actor: USER,
      },
      convergence,
    );

    expect(convergence.activityEntries).toEqual([]);
  });

  describe("the resolution notice", () => {
    const tracker: StatusActor = { kind: "tracker", tracker: "github" };

    it.each([USER, API, tracker])(
      "marks it and opens the Reviewer notification window of each Feedback that becomes resolved",
      async (actor) => {
        const convergence = inMemoryStatusConvergence(
          { a: "new", b: "in_progress" },
          [],
          { reviewerIds: { a: "reviewer_a", b: "reviewer_b" } },
        );

        await updateStatus(
          { feedbackIds: ["a", "b"], status: "resolved", actor },
          convergence,
        );

        expect([...convergence.resolutionNotices]).toEqual(["a", "b"]);
        expect(convergence.notificationRequests).toEqual([
          { reviewerId: "reviewer_a", feedbackId: "a" },
          { reviewerId: "reviewer_b", feedbackId: "b" },
        ]);
      },
    );

    it("opens no window when a User resolves a resolved Feedback again", async () => {
      const convergence = inMemoryStatusConvergence({ a: "resolved" });

      await updateStatus(
        { feedbackIds: ["a"], status: "resolved", actor: USER },
        convergence,
      );

      expect(convergence.resolutionNotices.size).toBe(0);
      expect(convergence.notificationRequests).toEqual([]);
    });

    it.each(["in_progress", "archived", "new"] as const)(
      "announces nothing for %s, and a reopening clears the pending notice",
      async (status) => {
        const convergence = inMemoryStatusConvergence({ a: "new" });
        await updateStatus(
          { feedbackIds: ["a"], status: "resolved", actor: USER },
          convergence,
        );

        await updateStatus(
          { feedbackIds: ["a"], status, actor: USER },
          convergence,
        );

        expect(convergence.resolutionNotices.size).toBe(0);
        expect(convergence.notificationRequests).toHaveLength(1);
      },
    );

    it("marks it again on a new resolution after a reopening", async () => {
      const convergence = inMemoryStatusConvergence({ a: "resolved" });

      await updateStatus(
        { feedbackIds: ["a"], status: "new", actor: USER },
        convergence,
      );
      await updateStatus(
        { feedbackIds: ["a"], status: "resolved", actor: USER },
        convergence,
      );

      expect([...convergence.resolutionNotices]).toEqual(["a"]);
      expect(convergence.notificationRequests).toEqual([
        { reviewerId: "reviewer_1", feedbackId: "a" },
      ]);
    });

    it("marks nothing and opens no window on a resolution with notify: false", async () => {
      const convergence = inMemoryStatusConvergence({ a: "new" });

      const written = await updateStatus(
        { feedbackIds: ["a"], status: "resolved", actor: API, notify: false },
        convergence,
      );

      expect(written).toEqual(["a"]);
      expect(convergence.resolutionNotices.size).toBe(0);
      expect(convergence.notificationRequests).toEqual([]);
    });

    it("still clears a pending notice when a Feedback leaves resolved with notify: false", async () => {
      const convergence = inMemoryStatusConvergence({ a: "new" });
      await updateStatus(
        { feedbackIds: ["a"], status: "resolved", actor: USER },
        convergence,
      );

      await updateStatus(
        { feedbackIds: ["a"], status: "new", actor: API, notify: false },
        convergence,
      );

      expect(convergence.resolutionNotices.size).toBe(0);
    });
  });
});
