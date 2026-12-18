import Link from "next/link";
import { BRAND, CONTACT_EMAIL } from "@/lib/brand";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-stone-300/60 py-6 text-sm text-stone-500">
      <div className="mx-auto flex max-w-3xl flex-wrap gap-x-6 gap-y-2 px-5">
        <span>© 2026 {BRAND}</span>
        <Link href="/privacy" className="hover:underline">
          Privacy Policy
        </Link>
        <Link href="/terms" className="hover:underline">
          Terms of Service
        </Link>
        <Link href="/sms" className="hover:underline">
          SMS Terms
        </Link>
        <a href={`mailto:${CONTACT_EMAIL}`} className="hover:underline">
          {CONTACT_EMAIL}
        </a>
      </div>
    </footer>
  );
}
