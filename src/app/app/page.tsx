import { asc } from "drizzle-orm";
import { withHousehold } from "@/db/client";
import { accounts, households, members } from "@/db/schema";
import { getCurrentMember } from "@/lib/session";

export default async function Dashboard() {
  const me = await getCurrentMember();
  const { household, people, accountCount } = await withHousehold(
    me,
    async (tx) => {
      const [household] = await tx.select().from(households);
      const people = await tx
        .select()
        .from(members)
        .orderBy(asc(members.createdAt));
      const accountCount = (await tx.select({ id: accounts.id }).from(accounts))
        .length;
      return { household, people, accountCount };
    },
  );

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-semibold">{household.name}</h1>
        <p className="text-sm text-stone-500">
          Time zone: {household.timeZone}
        </p>
      </section>

      <section className="rounded-lg border border-stone-300/70 p-4">
        <h2 className="font-medium">Members</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {people.map((p) => (
            <li key={p.id}>
              {p.displayName}{" "}
              <span className="text-stone-500">
                ({p.role}
                {p.id === me.memberId ? ", you" : ""})
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-500">
        {accountCount === 0
          ? "No bills or accounts yet. Adding them arrives in the next phase."
          : `${accountCount} accounts`}
      </section>
    </div>
  );
}
