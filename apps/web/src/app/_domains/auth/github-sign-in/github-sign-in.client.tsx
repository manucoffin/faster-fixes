"use client";

import { defaultRedirect } from "@/app/_constants/routes";
import { signIn } from "@/lib/auth";
import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { GithubIcon } from "@workspace/ui/components/icons/github-icon";
import { Separator } from "@workspace/ui/components/separator";
import { AlertCircleIcon } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { readGitHubSignInError } from "../_helpers/read-github-sign-in-error";

/**
 * Signs a User in or up with GitHub. A refusal comes back to the current page
 * with its query, so `nextUrl` and an MCP connection's flow survive a retry.
 */
export function GitHubSignIn() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("nextUrl");

  const signInMutation = useMutation({
    mutationFn: async () => {
      const retryQuery = new URLSearchParams(searchParams);
      retryQuery.delete("error");
      retryQuery.delete("error_description");
      const query = retryQuery.toString();

      const { error } = await signIn.social({
        provider: "github",
        callbackURL:
          nextUrl === null || nextUrl === "" ? defaultRedirect : nextUrl,
        errorCallbackURL: query === "" ? pathname : `${pathname}?${query}`,
      });
      if (error) throw new Error("GitHub sign-in refused");
    },
  });

  // A request refused before leaving for GitHub has no code to read.
  const errorCode = signInMutation.isError ? "" : searchParams.get("error");

  return (
    <div className="space-y-4">
      {errorCode !== null && !signInMutation.isPending && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            <p>{readGitHubSignInError(errorCode)}</p>
          </AlertDescription>
        </Alert>
      )}

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={signInMutation.isPending}
        onClick={() => signInMutation.mutate()}
      >
        <GithubIcon className="size-4" />
        {signInMutation.isPending
          ? "Redirecting to GitHub..."
          : "Continue with GitHub"}
      </Button>

      <div className="flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-xs text-muted-foreground">or</span>
        <Separator className="flex-1" />
      </div>
    </div>
  );
}
