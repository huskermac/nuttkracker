import { randomUUID } from "node:crypto";
import type { Channel, Notifier, OutboundMessage, SendResult } from "./types";

/** Development adapter: prints the message instead of sending it. */
export class ConsoleNotifier implements Notifier {
  readonly provider = "console";
  constructor(readonly channel: Channel) {}
  async send(msg: OutboundMessage): Promise<SendResult> {
    console.log(
      `[notify:${this.channel}] to=${msg.to} ${msg.subject ? `subject="${msg.subject}" ` : ""}${msg.body}`,
    );
    return {
      provider: this.provider,
      providerMessageId: `console-${randomUUID()}`,
    };
  }
}
