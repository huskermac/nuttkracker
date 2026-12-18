import { ConsoleNotifier } from "./console";
import type { Channel, Notifier } from "./types";

/**
 * Chooses the adapter for each channel from configuration. Phase 0 ships only
 * the console adapter; Phase 1 adds Twilio (SMS) and Resend/Postmark (email)
 * here, selected by SMS_PROVIDER / EMAIL_PROVIDER, without other code changes.
 */
export function notifierFor(channel: Channel): Notifier {
  const provider =
    (channel === "sms"
      ? process.env.SMS_PROVIDER
      : process.env.EMAIL_PROVIDER) ?? "console";
  switch (provider) {
    case "console":
      return new ConsoleNotifier(channel);
    default:
      throw new Error(
        `No ${channel} notifier is implemented for provider "${provider}" yet`,
      );
  }
}

export type { Channel, Notifier, OutboundMessage, SendResult } from "./types";
