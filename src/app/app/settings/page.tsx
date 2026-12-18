import Link from "next/link";
import { eq } from "drizzle-orm";
import { withHousehold } from "@/db/client";
import { members } from "@/db/schema";
import { getCurrentMember } from "@/lib/session";
import { SMS_CONSENT_TEXT } from "@/lib/brand";
import { InviteForm, NotificationForm } from "./forms";

export default async function Settings() {
  const me = await getCurrentMember();
  const [profile] = await withHousehold(me, (tx) =>
    tx.select().from(members).where(eq(members.id, me.memberId)),
  );

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="rounded-lg border border-stone-300/70 p-4">
        <h2 className="mb-3 font-medium">Reminders</h2>
        <NotificationForm
          mobileNumber={profile.mobileNumber ?? ""}
          smsEnabled={profile.smsEnabled}
          emailEnabled={profile.emailEnabled}
          consentText={SMS_CONSENT_TEXT}
        />
        <p className="mt-3 text-xs text-stone-500">
          See the{" "}
          <Link href="/sms" className="underline">
            SMS Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
      </section>

      {me.role === "owner" && (
        <section className="rounded-lg border border-stone-300/70 p-4">
          <h2 className="mb-3 font-medium">Invite a household member</h2>
          <InviteForm />
        </section>
      )}
    </div>
  );
}
