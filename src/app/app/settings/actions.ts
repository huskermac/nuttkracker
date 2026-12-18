"use server";

import { clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { withHousehold } from "@/db/client";
import { members } from "@/db/schema";
import { getCurrentMember } from "@/lib/session";
import { SITE_URL, SMS_CONSENT_TEXT } from "@/lib/brand";

export type ActionResult = { ok: boolean; message: string };

/** Accepts common US formats and returns E.164 (+1XXXXXXXXXX), or null if invalid. */
function toE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

const profileSchema = z.object({
  mobileNumber: z.string().trim().max(32).optional().default(""),
  smsConsent: z.literal("on").optional(),
  emailEnabled: z.literal("on").optional(),
});

export async function saveNotificationSettings(
  _prev: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  const me = await getCurrentMember();
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Please check the form." };
  const { mobileNumber, smsConsent, emailEnabled } = parsed.data;

  const e164 = mobileNumber ? toE164(mobileNumber) : null;
  if (mobileNumber && !e164)
    return { ok: false, message: "Enter a 10-digit US mobile number." };
  if (smsConsent && !e164)
    return {
      ok: false,
      message: "A mobile number is needed for text reminders.",
    };

  await withHousehold(me, async (tx) => {
    const [current] = await tx
      .select()
      .from(members)
      .where(eq(members.id, me.memberId));
    const turningOn = Boolean(smsConsent) && !current.smsEnabled;
    const numberChanged = e164 !== current.mobileNumber;
    await tx
      .update(members)
      .set({
        mobileNumber: e164,
        emailEnabled: Boolean(emailEnabled),
        smsEnabled: Boolean(smsConsent),
        // Fresh consent is recorded whenever texts are switched on or the number changes.
        ...(smsConsent && (turningOn || numberChanged)
          ? {
              smsConsentAt: new Date(),
              smsConsentText: SMS_CONSENT_TEXT,
              smsOptedOutAt: null,
            }
          : {}),
      })
      .where(eq(members.id, me.memberId));
  });
  revalidatePath("/app/settings");
  return { ok: true, message: "Saved." };
}

const inviteSchema = z.object({ email: z.email() });

export async function inviteMember(
  _prev: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  const me = await getCurrentMember();
  if (me.role !== "owner")
    return { ok: false, message: "Only the household owner can invite." };
  const parsed = inviteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { ok: false, message: "Enter a valid email address." };

  const clerk = await clerkClient();
  try {
    await clerk.invitations.createInvitation({
      emailAddress: parsed.data.email,
      // Clerk copies this onto the new user; first sign-in uses it to join this household.
      publicMetadata: { householdId: me.householdId },
      redirectUrl: `${SITE_URL}/sign-up`,
      expiresInDays: 7,
    });
  } catch {
    return {
      ok: false,
      message: "Could not send the invitation. It may already be pending.",
    };
  }
  return { ok: true, message: `Invitation sent to ${parsed.data.email}.` };
}
