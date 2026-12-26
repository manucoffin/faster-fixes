"use client";

import { Button } from "@workspace/ui/components/button";
import { Loader2 } from "lucide-react";

type Props = {
  pending?: boolean;
} & React.ComponentProps<typeof Button>;

export function ActionButton({
  children,
  disabled,
  pending = false,
  ...props
}: Props) {
  return (
    <Button disabled={pending || disabled} type="submit" {...props}>
      {pending && <Loader2 className="mr-2 size-4 animate-spin" />}
      {children}
    </Button>
  );
}
