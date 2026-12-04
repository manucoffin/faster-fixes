// PROTOTYPE, throwaway. Reads and writes the search params the prototype is driven by.
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function usePrototypeParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return {
    get: (name: string) => searchParams.get(name),
    set(changes: Record<string, string | null>) {
      const next = new URLSearchParams(searchParams);
      for (const [name, value] of Object.entries(changes)) {
        if (value === null) next.delete(name);
        else next.set(name, value);
      }
      router.replace(`${pathname}?${next.toString()}` as Route, {
        scroll: false,
      });
    },
  };
}
