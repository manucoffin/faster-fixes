import { AppLogo } from "@/app/_components/app-logo";
import { PublicMessage } from "@/app/_components/public-message";

// One message for every dead link: it gives no reason.
export function FeedbackLinkNotFound() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-xl justify-center py-6">
        <AppLogo className="text-lg" />
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center pb-16">
        <PublicMessage
          title="This link no longer works"
          description="Ask the team that sent it to you for a new link."
        />
      </main>
    </>
  );
}
