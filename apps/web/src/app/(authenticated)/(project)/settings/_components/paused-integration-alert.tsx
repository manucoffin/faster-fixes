import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { CirclePause } from "lucide-react";
import type { ReactNode } from "react";

type PausedIntegrationAlertProps = {
  title: string;
  description: string;
  /** The Unlink action of the Integration, when it has one. */
  children?: ReactNode;
};

/**
 * A Project link kept on a Plan without its Integration: nothing goes through
 * it, and the only things left to do are upgrading and unlinking.
 */
export function PausedIntegrationAlert({
  title,
  description,
  children,
}: PausedIntegrationAlertProps) {
  return (
    <div className="flex flex-col gap-4">
      <Alert>
        <CirclePause />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{description}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="w-fit" asChild>
          <a href="/organization/billing">Upgrade your plan</a>
        </Button>
        {children}
      </div>
    </div>
  );
}
