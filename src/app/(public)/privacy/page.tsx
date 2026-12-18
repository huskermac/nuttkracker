import type { Metadata } from "next";
import {
  BRAND,
  CONTACT_EMAIL,
  OPERATOR,
  POLICY_EFFECTIVE_DATE,
} from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <article className="prose-legal py-6">
      <h1 className="text-2xl font-bold">Privacy Policy</h1>
      <p className="text-sm text-stone-500">
        Effective {POLICY_EFFECTIVE_DATE}
      </p>

      <p>
        {BRAND} (&quot;we&quot;, &quot;us&quot;) is a private, invitation-only
        application operated by {OPERATOR}. It helps the members of a single
        household track their bills and debts and sends them reminders. This
        policy explains what information we collect and how we use it.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li>
          Account information: your name, email address and sign-in credentials,
          managed by our sign-in provider.
        </li>
        <li>
          Mobile phone number, only if you choose to receive text message
          reminders, together with the date and wording of your consent.
        </li>
        <li>
          Household financial records that members enter: payee names, the last
          four digits of account numbers, balances, credit limits, interest
          rates, due dates and payment records.
        </li>
      </ul>
      <p>
        We never collect full account or card numbers, online-banking passwords,
        Social Security numbers or dates of birth.
      </p>

      <h2>How we use information</h2>
      <ul>
        <li>To show household members their bills, balances and reports.</li>
        <li>
          To send the reminders and notes that members have asked for, by text
          message and email.
        </li>
        <li>To keep the service secure, including an audit log of changes.</li>
      </ul>
      <p>
        We do not use your information for advertising, and the application
        contains no advertising or analytics trackers.
      </p>

      <h2>Text messaging</h2>
      <p>
        Mobile numbers and text messaging opt-in data and consent will not be
        shared with third parties or affiliates for marketing or promotional
        purposes. Your number is used only to deliver the reminders you opted
        into. Information sharing with subcontractors in support of our
        services, such as our text message provider, is permitted. You can stop
        texts at any time by replying STOP.
      </p>

      <h2>Who we share information with</h2>
      <p>
        We do not sell or rent personal information. We share it only with the
        service providers that run the application on our behalf, under their
        own privacy and security obligations: our hosting and database provider,
        our sign-in provider, our text message provider, our email delivery
        provider and our error-monitoring provider. We may disclose information
        if required by law.
      </p>

      <h2>Security and retention</h2>
      <p>
        All traffic is encrypted in transit, data is encrypted at rest by our
        database provider, sign-in requires two-factor authentication, and each
        household&apos;s data is isolated from any other. We keep records for as
        long as the household uses the service. A member may ask us to delete
        their information at any time.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>
          Turn text or email reminders on or off in Settings, or reply STOP to
          any text.
        </li>
        <li>
          Ask for a copy of your information, or its deletion, by emailing{" "}
          {CONTACT_EMAIL}.
        </li>
      </ul>

      <h2>Children</h2>
      <p>
        {BRAND} is not directed to children under 13 and does not knowingly
        collect their information.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we will update the effective date above and tell
        household members in the app.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy:{" "}
        <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </article>
  );
}
