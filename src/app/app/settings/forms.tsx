"use client";

import { useActionState } from "react";
import type { ActionResult } from "./actions";
import { inviteMember, saveNotificationSettings } from "./actions";

const initial: ActionResult = { ok: true, message: "" };

export function NotificationForm(props: {
  mobileNumber: string;
  smsEnabled: boolean;
  emailEnabled: boolean;
  consentText: string;
}) {
  const [state, action, pending] = useActionState(
    saveNotificationSettings,
    initial,
  );
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Mobile number</span>
        <input
          name="mobileNumber"
          type="tel"
          autoComplete="tel"
          defaultValue={props.mobileNumber}
          placeholder="(402) 555-1234"
          className="mt-1 block w-full rounded-md border border-stone-300 bg-transparent px-3 py-2"
        />
      </label>
      <label className="flex items-start gap-3">
        <input
          name="smsConsent"
          type="checkbox"
          defaultChecked={props.smsEnabled}
          className="mt-1 h-4 w-4"
        />
        <span className="text-sm text-stone-600 dark:text-stone-300">
          {props.consentText}
        </span>
      </label>
      <label className="flex items-center gap-3">
        <input
          name="emailEnabled"
          type="checkbox"
          defaultChecked={props.emailEnabled}
          className="h-4 w-4"
        />
        <span className="text-sm">Email reminders</span>
      </label>
      <button
        disabled={pending}
        className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:text-stone-900"
      >
        {pending ? "Saving…" : "Save"}
      </button>
      {state.message && (
        <p
          className={
            state.ok ? "text-sm text-green-700" : "text-sm text-red-700"
          }
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteMember, initial);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <label className="block flex-1">
        <span className="text-sm font-medium">Email address</span>
        <input
          name="email"
          type="email"
          required
          className="mt-1 block w-full rounded-md border border-stone-300 bg-transparent px-3 py-2"
        />
      </label>
      <button
        disabled={pending}
        className="rounded-full border px-4 py-2 text-sm disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send invitation"}
      </button>
      {state.message && (
        <p
          className={`w-full text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
