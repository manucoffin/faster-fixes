import { vi } from "vitest";

export type SubscriptionRow = {
  plan: string;
  /** Defaults to `active`. */
  status?: string;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  createdAt?: Date;
};

export type UsageRow = { organizationId: string; createdAt: Date };

/**
 * The two tables a paid narrated Recording count reads: one Subscription
 * started at `periodStart`, and `usages`, which a test may push into.
 */
export function narratedUsageTables(
  periodStart: Date,
  subscription: SubscriptionRow | null,
  usages: UsageRow[],
) {
  return {
    subscription: {
      findFirst: vi.fn().mockResolvedValue(
        subscription && {
          status: "active",
          periodStart,
          periodEnd: null,
          createdAt: periodStart,
          ...subscription,
        },
      ),
    },
    narratedRecordingUsage: {
      count: vi.fn(
        ({
          where,
        }: {
          where: { organizationId: string; createdAt: { gte: Date } };
        }) =>
          Promise.resolve(
            usages.filter(
              (usage) =>
                usage.organizationId === where.organizationId &&
                usage.createdAt >= where.createdAt.gte,
            ).length,
          ),
      ),
    },
  };
}
