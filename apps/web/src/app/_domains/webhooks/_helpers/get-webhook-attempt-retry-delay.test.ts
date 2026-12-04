import { describe, expect, it } from "vitest";

import { getWebhookAttemptRetryDelay } from "./get-webhook-attempt-retry-delay";
import { WEBHOOK_ATTEMPT_MAX_COUNT } from "./webhook-limits";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

describe("getWebhookAttemptRetryDelay", () => {
  it.each([
    [1, 5 * SECOND],
    [2, 5 * MINUTE],
    [3, 30 * MINUTE],
    [4, 2 * HOUR],
    [5, 5 * HOUR],
    [6, 10 * HOUR],
    [7, 10 * HOUR],
  ])("waits after a failed Attempt of rank %i", (rank, delay) => {
    expect(getWebhookAttemptRetryDelay(rank)).toBe(delay);
  });

  it("has no next Attempt after the eighth", () => {
    expect(WEBHOOK_ATTEMPT_MAX_COUNT).toBe(8);
    expect(getWebhookAttemptRetryDelay(8)).toBeNull();
    expect(getWebhookAttemptRetryDelay(9)).toBeNull();
  });

  it("spreads the Attempts over about 27 h 30", () => {
    const total = [1, 2, 3, 4, 5, 6, 7].reduce(
      (sum, rank) => sum + (getWebhookAttemptRetryDelay(rank) ?? 0),
      0,
    );

    expect(total).toBe(27 * HOUR + 35 * MINUTE + 5 * SECOND);
  });
});
