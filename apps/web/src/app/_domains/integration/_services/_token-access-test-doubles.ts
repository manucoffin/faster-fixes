import { vi } from "vitest";

export const ORGANIZATION_ID = "organization_1";
export const ACCESS_TOKEN = "access-token-in-store";
export const REFRESH_TOKEN = "refresh-token-in-store";

export const FRESH = new Date(Date.now() + 10 * 60_000);
export const EXPIRED = new Date(Date.now() - 60_000);

export const installationUpdate = vi.fn();
export const installationFindUnique = vi.fn();
export const queryRaw = vi.fn();

type PrismaDouble = {
  $queryRaw: typeof queryRaw;
  $transaction: <T>(run: (tx: PrismaDouble) => Promise<T>) => Promise<T>;
};

/** A database client that knows one Installation model only. */
export function installationPrismaDouble(
  model: "jiraInstallation" | "trelloInstallation",
) {
  const double: PrismaDouble = {
    [model]: { findUnique: installationFindUnique, update: installationUpdate },
    $queryRaw: queryRaw,
    $transaction: (run) => run(double),
  };
  return double;
}

/** Seeds the row `findUnique` reads on the fast path, and the one the lock returns. */
export function installationSeeder(
  installationId: string,
  encryptToken: (plain: string) => string,
) {
  return (
    tokenExpiresAt: Date | null,
    refreshToken: string | null = REFRESH_TOKEN,
  ) => {
    installationFindUnique.mockResolvedValue({
      accessToken: encryptToken(ACCESS_TOKEN),
      tokenExpiresAt,
    });
    queryRaw.mockResolvedValue([
      {
        id: installationId,
        accessToken: encryptToken(ACCESS_TOKEN),
        refreshToken: refreshToken ? encryptToken(refreshToken) : null,
        tokenExpiresAt,
      },
    ]);
  };
}

export function atlassianAnswers(status: number, body = "") {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      text: async () => body,
      json: async (): Promise<unknown> => JSON.parse(body),
    }),
  );
}
