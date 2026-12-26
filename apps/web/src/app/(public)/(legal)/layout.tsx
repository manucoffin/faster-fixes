import type { LayoutParams } from "@/types/next";

export default function LegalLayout({ children }: LayoutParams) {
  return (
    <section className="w-full py-16 md:py-32">
      <div className="container mx-auto flex h-full max-w-3xl flex-col items-center">
        <article className="wysiwyg max-w-none dark:wysiwyg-invert">
          {children}
        </article>
      </div>
    </section>
  );
}
