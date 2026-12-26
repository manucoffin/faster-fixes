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
});
