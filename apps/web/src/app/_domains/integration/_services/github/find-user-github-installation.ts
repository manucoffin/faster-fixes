import { Octokit } from "@octokit/core";

/** The GitHub account (user or organization) an App installation belongs to. */
export type GitHubInstallationAccount = {
  login: string;
  type: string;
  avatarUrl: string | null;
};

type InstallationsResponseData = {
  installations: {
    id: number;
    account: { login: string; type: string; avatar_url?: string };
  }[];
};

const PAGE_SIZE = 100;

/**
 * The account behind an App installation, or `null` when the GitHub user behind
 * the token cannot access that installation. Installation ids are guessable and
 * the App itself can read every one, so asking as the user is what proves the
 * caller may connect it. An unreachable GitHub collapses into the same `null`,
 * because the User's only way out of either is to install the App again.
 */
export async function findUserGitHubInstallation({
  accessToken,
  installationId,
}: {
  accessToken: string;
  installationId: number;
}) {
  const octokit = new Octokit({ auth: accessToken });

  try {
    for (let page = 1; ; page++) {
      const response = await octokit.request("GET /user/installations", {
        per_page: PAGE_SIZE,
        page,
      });
      const { installations } = response.data as InstallationsResponseData;

      const installation = installations.find(
        ({ id }) => id === installationId,
      );
      if (installation) {
        const { account } = installation;
        return {
          login: account.login,
          type: account.type,
          avatarUrl: account.avatar_url ?? null,
        } satisfies GitHubInstallationAccount;
      }
      if (installations.length < PAGE_SIZE) return null;
    }
  } catch {
    return null;
  }
}

export type FindUserGitHubInstallationOutput = Awaited<
  ReturnType<typeof findUserGitHubInstallation>
>;
