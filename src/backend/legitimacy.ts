import type { PreScan } from './prescan';
import { analyseBrand } from './tools/domain';

/**
 * Legitimacy check: deterministic signals that a message is GENUINE.
 *
 * A scam checker that flags real bank alerts or a friend's "dinner tonight?"
 * is useless, because people stop trusting it. So the system looks for signs of a real
 * message as carefully as for signs of a scam, in code, before any AI call:
 *
 *  - India's DLT rules: business SMS come from registered headers such as
 *    "AX-HDFCBK-S". Scammers mostly use ordinary 10-digit mobile numbers.
 *  - Genuine OTP/transaction alerts WARN you not to share the OTP; scams ASK
 *    you to share it.
 *  - A message with no link, no payment request, no OTP/PIN request and no
 *    pressure is just a normal message, whoever sent it.
 *
 * These facts are shown to the model, used by the output guardrails
 * (agent/verdict.ts) and by the no-AI fallback (agent/fallback.ts).
 */

const DLT_HEADER = /^[A-Z]{2}-[A-Z0-9]{3,9}(?:-[SPTG])?$/i;
const NEGATED_SHARE = /\b(?:do not|don't|dont|never|not to|please don't|pls don't)\s+(?:share|disclose|tell|give)\b[^.!?\n]*/gi;
const SAFETY_NOTICE = /\b(?:do not|don't|dont|never|not to)\s+(?:share|disclose)\b|\bif (?:this was )?not (?:done by )?you\b|\bnot initiated by you\b/i;
const ASKS_TO_SHARE =
  /\b(?:share|send|tell|give|forward|enter|provide|confirm|reply with|type)\b[^.!?\n]{0,40}\b(?:otp|upi pin|pin|cvv|password|card number|card details|bank details)\b/i;
const CONTACT_ASK = /\b(?:call|contact|whatsapp|dial|ring|message|sms|reach)\b[^.!?\n]{0,40}(?:\+?\d[\d\s-]{8,}\d)|(?:telegram|whatsapp)\s+(?:group|channel|me|us)\b/i;
const MONEY_ASK = /\b(?:pay|send money|transfer|deposit|processing fee|registration fee|delivery fee|redelivery fee|security deposit|refundable fee)\b/i;

export interface Legitimacy {
  /** registered business sender ID (DLT header), if the claimed sender is one */
  registeredSender: string | null;
  /** warns the reader not to share OTP/PIN, like real bank alerts do */
  safetyNotice: boolean;
  /** asks the reader to share/enter an OTP, PIN, password or card details */
  asksToShareSecret: boolean;
  /** asks the reader to pay or transfer money */
  asksForMoney: boolean;
  /** asks the reader to call / WhatsApp a number written in the message, or join a group */
  asksToContact: boolean;
  /** no links, money, secrets, pressure, authority claims or tricks at all */
  plainConversation: boolean;
  /** every link goes to a brand's official domain (false when there are no links) */
  allLinksOfficial: boolean;
  /** registered sender ID, only official links, and asks for nothing risky */
  trustedBusinessMessage: boolean;
  /** human-readable reassuring facts (shown in the UI and given to the model) */
  signals: string[];
}

export function assessLegitimacy(text: string, p: PreScan, sender?: string): Legitimacy {
  const s = sender?.trim() ?? '';
  const registeredSender = DLT_HEADER.test(s) ? s.toUpperCase() : null;
  const safetyNotice = SAFETY_NOTICE.test(text);
  // "Do not share this OTP" must not count as asking you to share it.
  const asksToShareSecret = ASKS_TO_SHARE.test(text.replace(NEGATED_SHARE, ' '));
  const asksForMoney = MONEY_ASK.test(text);
  const asksToContact = CONTACT_ASK.test(text);

  const plainConversation =
    p.urls.length === 0 &&
    p.upiIds.length === 0 &&
    p.amounts.length === 0 &&
    p.urgencyCues.length === 0 &&
    p.authorityClaims.length === 0 &&
    p.asksForSecrets.length === 0 &&
    p.remoteAccessApps.length === 0 &&
    !p.mentionsApk &&
    p.hiddenCharacters === 0 &&
    !p.injection.detected &&
    !asksToShareSecret &&
    !asksForMoney &&
    !asksToContact;

  const hosts = p.urls.map((u) => u.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0]);
  const allLinksOfficial = hosts.length > 0 && hosts.every((h) => analyseBrand(h).isOfficialDomainOf !== null);

  const trustedBusinessMessage =
    registeredSender !== null &&
    (p.urls.length === 0 || allLinksOfficial) &&
    p.upiIds.length === 0 &&
    p.remoteAccessApps.length === 0 &&
    !p.mentionsApk &&
    p.hiddenCharacters === 0 &&
    !p.injection.detected &&
    !asksToShareSecret &&
    !asksForMoney &&
    !asksToContact;

  const signals: string[] = [];
  if (registeredSender) signals.push(`Sent from a registered business sender ID (${registeredSender}); scammers usually use 10-digit mobile numbers`);
  if (safetyNotice && !asksToShareSecret) signals.push('Warns you NOT to share your OTP/PIN, as genuine bank alerts do');
  if (allLinksOfficial) signals.push('Every link goes to the official website of the company it names');
  if (plainConversation) signals.push('Reads like a normal message: no links, payment requests, OTP/PIN requests or pressure');

  return { registeredSender, safetyNotice, asksToShareSecret, asksForMoney, asksToContact, plainConversation, allLinksOfficial, trustedBusinessMessage, signals };
}

/** Compact lines for the model prompt (same key: value style as the pre-scan). */
export function legitimacyForPrompt(l: Legitimacy): string {
  const yn = (b: boolean) => (b ? 'yes' : 'no');
  return [
    `registered_business_sender_id: ${l.registeredSender ?? 'no'}`,
    `warns_not_to_share_otp_or_pin: ${yn(l.safetyNotice)}`,
    `asks_you_to_share_otp_pin_password_or_card: ${yn(l.asksToShareSecret)}`,
    `asks_you_to_pay_or_transfer_money: ${yn(l.asksForMoney)}`,
    `asks_you_to_call_or_message_a_number_or_group: ${yn(l.asksToContact)}`,
    `all_links_go_to_official_sites: ${yn(l.allLinksOfficial)}`,
    `plain_personal_message: ${yn(l.plainConversation)}`,
    `trusted_business_message: ${yn(l.trustedBusinessMessage)}`,
  ].join('\n');
}
