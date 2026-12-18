import type { Metadata } from "next";
import Link from "next/link";
import {
  BRAND,
  CONTACT_EMAIL,
  OPERATOR,
  POLICY_EFFECTIVE_DATE,
} from "@/lib/brand";

export const metadata: Metadata = { title: "Terms of Service" };

export default function Terms() {
  return (
    <article className="prose-legal py-6">
      <h1 className="text-2xl font-bold">Terms of Service</h1>
      <p className="text-sm text-stone-500">
        Effective {POLICY_EFFECTIVE_DATE}
      </p>

      <p>
        These terms govern use of {BRAND}, a private application operated by{" "}
        {OPERATOR}. Access is by invitation only. By signing in you agree to
        these terms.
      </p>

      <h2>The service</h2>
      <p>
        {BRAND} records bills, debts and payments that household members enter,
        and sends reminders and notes by text message and email. It does not
        move money, pay bills, or connect to bank accounts.
      </p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>
          Keep your sign-in and second factor secure, and do not share your
          account.
        </li>
        <li>
          Enter only information you are entitled to record. Never enter full
          account numbers or passwords.
        </li>
        <li>
          Remain responsible for paying your bills on time. Reminders are a
          convenience and can be delayed or missed by carriers or email
          providers.
        </li>
      </ul>

      <h2>Text messages</h2>
      <p>
        Text reminders are optional and governed by our{" "}
        <Link className="underline" href="/sms">
          SMS Terms
        </Link>
        , which form part of these terms.
      </p>

      <h2>No financial advice</h2>
      <p>
        Reports and payoff estimates are informational and are not financial,
        tax or legal advice.
      </p>

      <h2>Availability and liability</h2>
      <p>
        The service is provided &quot;as is&quot; without warranties. To the
        extent permitted by law, the operator is not liable for late fees,
        interest or other losses arising from a missed or delayed reminder or
        from inaccurate information entered into the service.
      </p>

      <h2>Ending use</h2>
      <p>
        You may stop using {BRAND} at any time and ask for your information to
        be deleted.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms and will change the effective date when we do.
        Contact:{" "}
        <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </article>
  );
}
