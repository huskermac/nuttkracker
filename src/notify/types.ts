/**
 * The "notifier" seam from the design doc. Reminder logic only ever talks to
 * this interface; Twilio, Telnyx, an email service or web push are adapters
 * behind it, so swapping a provider never touches the reminder engine.
 */
export type Channel = "sms" | "email" | "push";

export type OutboundMessage = {
  /** The notification (outbox) row id; passed to providers as an idempotency reference. */
  notificationId: string;
  to: string; // E.164 phone number, email address, or push subscription id
  subject?: string; // email only
  body: string;
};

export type SendResult = { provider: string; providerMessageId: string };

export interface Notifier {
  readonly channel: Channel;
  readonly provider: string;
  send(msg: OutboundMessage): Promise<SendResult>;
}

/** Thrown for failures that retrying will not fix (bad number, opted out); the worker falls back to email. */
export class PermanentSendError extends Error {}
