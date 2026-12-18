import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { BRAND } from "@/lib/brand";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
        <Link href="/" className="text-lg font-bold text-brand">
          {BRAND}
        </Link>
        <Link
          href="/app"
          className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-white dark:text-stone-900"
        >
          Sign in
        </Link>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-12">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
