import Link from "next/link";
import { Suspense } from "react";
import { UserButton } from "@clerk/nextjs";
import { BRAND } from "@/lib/brand";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-stone-300/60">
        <nav className="mx-auto flex max-w-3xl items-center gap-5 px-5 py-3">
          <Link href="/app" className="font-bold text-brand">
            {BRAND}
          </Link>
          <Link href="/app" className="text-sm">
            Home
          </Link>
          <Link href="/app/settings" className="text-sm">
            Settings
          </Link>
          <span className="ml-auto">
            <Suspense>
              <UserButton />
            </Suspense>
          </span>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-6">
        <Suspense fallback={<p className="text-stone-500">Loading…</p>}>
          {children}
        </Suspense>
      </main>
    </>
  );
}
