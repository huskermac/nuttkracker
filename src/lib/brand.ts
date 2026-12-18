/** Single source for brand and compliance wording used on public pages and in texts. */
export const BRAND = "NuttKracker";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://nuttkracker.com";
export const CONTACT_EMAIL = "support@nuttkracker.com";
/** Shown on the Privacy and Terms pages. Set NEXT_PUBLIC_OPERATOR_NAME to the registrant's legal name. */
export const OPERATOR =
  process.env.NEXT_PUBLIC_OPERATOR_NAME ??
  "the NuttKracker operator, an individual sole proprietor";
export const POLICY_EFFECTIVE_DATE = "December 18, 2026";

/**
 * The exact sentence a member agrees to when turning on text reminders. It is
 * stored on the member row with a timestamp as proof of opt-in for carriers.
 */
export const SMS_CONSENT_TEXT =
  `I agree to receive recurring automated text messages from ${BRAND} at the mobile number above ` +
  `with bill due-date reminders and notes from my household. Message frequency varies (typically ` +
  `up to 30 messages per month). Message and data rates may apply. Reply HELP for help or STOP to ` +
  `cancel. Consent is not a condition of any purchase. See the SMS Terms and Privacy Policy.`;

export const SMS_SAMPLE_MESSAGES = [
  `${BRAND}: Chase Visa ...1234, $85.00 is due Jan 12. Mark it paid at nuttkracker.com/app. Reply STOP to opt out.`,
  `${BRAND}: Note from Steve: "Escrow changed on the mortgage, check the new amount." Reply STOP to opt out.`,
];
