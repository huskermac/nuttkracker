import type { Metadata } from "next";
import Link from "next/link";
import {
  BRAND,
  CONTACT_EMAIL,
  SMS_CONSENT_TEXT,
  SMS_SAMPLE_MESSAGES,
} from "@/lib/brand";

export const metadata: Metadata = { title: "SMS Terms" };

export default function SmsTerms() {
  return (
    <article className="prose-legal py-6">
      <h1 className="text-2xl font-bold">{BRAND} SMS Terms</h1>

      <h2>Program description</h2>
      <p>
        {BRAND} sends account notifications by text message to members of a
        private household who opt in: reminders that a bill is coming due or is
        past due, and notes sent by another member of the same household. No
        marketing messages are sent.
      </p>

      <h2>How you opt in</h2>
      <p>
        Text messages are off by default. A signed-in household member opts in
        on the Settings page by entering their mobile number and checking an
        unchecked box next to this statement:
      </p>
      <blockquote className="my-3 border-l-4 border-stone-300 pl-4 italic text-stone-600 dark:text-stone-300">
        {SMS_CONSENT_TEXT}
      </blockquote>
      <p>The date, time and wording of that consent are recorded.</p>

      <h2>Message frequency and cost</h2>
      <p>
        Message frequency varies with the number of bills, typically up to 30
        messages per month. Message and data rates may apply.
      </p>

      <h2>Sample messages</h2>
      <ul>
        {SMS_SAMPLE_MESSAGES.map((m) => (
          <li key={m}>
            <code className="text-sm">{m}</code>
          </li>
        ))}
      </ul>

      <h2>Help and opting out</h2>
      <p>
        Reply <strong>STOP</strong> to any message to stop receiving texts; you
        will receive one confirmation and no further texts. Reply{" "}
        <strong>HELP</strong> for help, or email {CONTACT_EMAIL}. You can also
        turn texts off in Settings at any time.
      </p>

      <h2>Carriers</h2>
      <p>Carriers are not liable for delayed or undelivered messages.</p>

      <h2>Privacy</h2>
      <p>
        Mobile numbers and opt-in data are never shared with third parties for
        marketing. See our{" "}
        <Link className="underline" href="/privacy">
          Privacy Policy
        </Link>{" "}
        and{" "}
        <Link className="underline" href="/terms">
          Terms of Service
        </Link>
        .
      </p>
    </article>
  );
}
