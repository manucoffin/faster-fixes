import { PublicMessage } from "@/app/_components/public-message";
import { signupUrl } from "@/app/_constants/routes";
import { MCP_SIGN_IN_EXPIRED_MESSAGE } from "@/app/_domains/auth/_helpers/mcp-sign-in-expired-message";
import { omitSignInErrorParams } from "@/app/_domains/auth/_helpers/omit-sign-in-error-params";
import { getMcpSignInQuery } from "@/app/_domains/auth/_services/get-mcp-sign-in-query";
import { GitHubSignIn } from "@/app/_domains/auth/github-sign-in/github-sign-in.client";
import { auth } from "@/server/auth";
import { isGitHubSignInEnabled } from "@/server/auth/config/social-providers";
import type { PageParams } from "@/types/next";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "./_features/login-form/login-form.client";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your account.",
};

export default async function LoginPage({ searchParams }: PageParams) {
  const signedQuery = await getMcpSignInQuery(
    omitSignInErrorParams(await searchParams),
  );
  const resumesMcpConnection = signedQuery.kind === "valid";

  // In a flow, a client may ask for a fresh sign-in: the form shows even
  // with a session.
  if (signedQuery.kind === "none") {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (session) redirect("/inbox");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        {signedQuery.kind === "expired" ? (
          <PublicMessage
            title="Sign-in expired"
            description={MCP_SIGN_IN_EXPIRED_MESSAGE}
          />
        ) : (
          <div className="space-y-6">
            <div className="space-y-2 text-center">
              <h1 className="text-2xl font-bold">Sign in to your account</h1>
              {resumesMcpConnection && (
                <p className="text-sm text-muted-foreground">
                  Sign in to connect your client to Faster Fixes.
                </p>
              )}
            </div>

            <Suspense>
              {isGitHubSignInEnabled() && <GitHubSignIn />}
              <LoginForm resumesMcpConnection={resumesMcpConnection} />
            </Suspense>

            {resumesMcpConnection ? (
              <p className="text-center text-sm text-muted-foreground">
                No account yet?{" "}
                <Link
                  href={signupUrl}
                  className="font-medium text-primary hover:underline"
                >
                  Sign up
                </Link>
                , then connect again from your client.
              </p>
            ) : (
              <div className="text-center text-sm">
                <span className="text-muted-foreground">
                  Don&apos;t have an account?{" "}
                </span>
                <Link
                  href={signupUrl}
                  className="font-medium text-primary hover:underline"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
