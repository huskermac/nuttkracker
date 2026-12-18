import { BRAND } from "@/lib/brand";

export default function Home() {
  return (
    <section className="py-10">
      <h1 className="text-3xl font-bold sm:text-4xl">{BRAND}</h1>
      <p className="mt-4 text-lg text-stone-600 dark:text-stone-300">
        A private household tool for keeping track of bills, loans and credit
        cards: what is due, what is paid, and whether the debt is going down.
      </p>
      <ul className="mt-8 space-y-3 text-stone-700 dark:text-stone-300">
        <li>• One monthly checklist of every bill, marked paid or unpaid.</li>
        <li>
          • Text and email reminders before each due date, sent only to
          household members who opt in.
        </li>
        <li>• Notes between household members tied to a specific bill.</li>
        <li>• Reports on balances, interest rates and payoff progress.</li>
      </ul>
      <p className="mt-10 rounded-lg border border-stone-300/70 p-4 text-sm text-stone-500">
        {BRAND} is invitation-only and used by a single household. There is no
        public sign-up.
      </p>
    </section>
  );
}
