"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { AlertCircleIcon, AlertTriangleIcon } from "lucide-react";
import * as React from "react";
import { AccountDeletionForm } from "./account-deletion-form.client";

export function AccountDeletionButton() {
  const trpc = useTRPC();
  const [open, setOpen] = React.useState(false);

  const isPasswordSetQuery = useQuery(
    trpc.authenticated.account.password.isSet.queryOptions(),
  );

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" className="w-fit self-end">
          Delete my account
        </Button>
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-center gap-3">
            <AlertTriangleIcon className="h-5 w-5 text-destructive" />
            <AlertDialogTitle>Permanently delete your account</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="pt-2">
            This action is irreversible. All your data will be permanently
            deleted and you will not be able to recover your account.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {matchQueryStatus(isPasswordSetQuery, {
          Loading: (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-9 w-48 self-end" />
            </div>
          ),
          Errored: (error) => (
            <>
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertTitle>Failed to load your password settings</AlertTitle>
                <AlertDescription>{getErrorMessage(error)}</AlertDescription>
              </Alert>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
              </AlertDialogFooter>
            </>
          ),
          Success: ({ data }) => (
            <AccountDeletionForm
              asksPassword={data !== false}
              onDeleted={() => setOpen(false)}
            />
          ),
        })}
      </AlertDialogContent>
    </AlertDialog>
  );
}
