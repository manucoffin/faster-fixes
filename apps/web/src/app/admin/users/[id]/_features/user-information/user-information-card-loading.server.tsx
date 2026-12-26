import { Card, CardHeader } from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";

export function UserInformationCardLoading() {
  return (
    <Card>
      <CardHeader>
        <p className="text-sm text-muted-foreground">Informations</p>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-8 w-64" />
      </CardHeader>
    </Card>
  );
}
