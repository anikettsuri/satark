import { scanForInjection, type InjectionScan } from './guardrails/injection';

/**
 * Deterministic pre-scan. Runs in <5 ms before any LLM call.
 *
 * Why not let the LLM extract links and numbers? Regexes are free, instant and
 * never hallucinate a URL. On a free-tier API the scarce resource is requests
 * per day, so anything that can be done without the model, is.
 */

export interface PreScan {
  urls: string[];
  phones: string[];
  upiIds: string[];
  emails: string[];
  amounts: string[];
  urgencyCues: string[];
  authorityClaims: string[];
  asksForSecrets: string[];
  remoteAccessApps: string[];
  mentionsApk: boolean;
  hiddenCharacters: number;
  injection: InjectionScan;
  /** 0-3, used to size the agent's step budget (see agent/models.ts). */
  complexity: number;
}

const URL_RE = /\b((?:https?|hxxps?):\/\/[^\s<>"')]+|(?:www\.)?[a-z0-9-]+(?:\[?\.\]?[a-z0-9-]+)*\[?\.\]?(?:com|in|net|org|info|xyz|top|icu|site|online|live|shop|club|link|click|buzz|cfd|sbs|vip|co|io|me|ly|gl|gd|at|to|cc|us|biz|app|page|dev|ru|cn|tk|ml|ga|cf|gq|win|loan|work|rest|lol|cyou|support|help|bank|gov\.in|co\.in|org\.in|net\.in|bank\.in)(?:\/[^\s<>"')]*)?)/gi;
const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi;
// UPI IDs look like name@handle where the handle has no ".tld" after it (unlike
// emails). A sentence-ending full stop ("pay to x@ybl.") must still count.
const UPI_RE = /\b[a-z0-9._-]{2,64}@[a-z]{2,20}\b(?![\w-]*\.[a-z]{2,})/gi;
const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,6}\b/g;
const AMOUNT_RE = /(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d+)?|\b[\d,]+(?:\.\d+)?\s?(?:rupees|lakh|crore)\b/gi;

// Plain time words like "today" or "tonight" are NOT urgency: friends say them all the time.
const URGENCY = ['immediately', 'urgent', 'urgently', 'within 24 hours', 'within 2 hours', 'by today', 'today itself', 'last warning', 'final notice', 'blocked', 'suspended', 'deactivated', 'disconnected', 'expire', 'expired', 'legal action', 'court case', 'will be cut', 'cut off', 'not updated', 'arrest', 'warrant', 'penalty', 'act now', 'limited time', 'abhi', 'turant', 'band ho jayega'];
const AUTHORITIES = ['cbi', 'police', 'customs', 'narcotics', 'ncb', 'enforcement directorate', ' ed ', 'rbi', 'reserve bank', 'trai', 'income tax', 'court', 'cyber cell', 'uidai', 'npci', 'sebi', 'electricity board', 'bses', 'india post', 'fedex', 'dhl', 'bluedart', 'customer care', 'bank manager', 'officer', 'electricity department'];
const SECRETS = ['otp', 'one time password', 'upi pin', 'pin', 'cvv', 'password', 'card number', 'aadhaar', 'aadhar', 'pan card', 'kyc', 'bank details', 'net banking'];
const REMOTE_APPS = ['anydesk', 'teamviewer', 'quicksupport', 'rustdesk', 'airdroid', 'screen share', 'screenshare'];
const HIDDEN_CHARS = /[​-‏‪-‮⁠-⁤﻿]/g;

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
// Whole-word matching: "pin" must not match "shopping", "ed" must not match "booked".
const escapeRe = (w: string) => w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const findWords = (lower: string, words: string[]) =>
  words.filter((w) => new RegExp(`(?<![a-z0-9])${escapeRe(w)}(?![a-z0-9])`).test(lower)).map((w) => w.trim());

export function preScan(raw: string): PreScan {
  const hiddenCharacters = (raw.match(HIDDEN_CHARS) ?? []).length;
  // Scammers insert zero-width characters to dodge keyword filters; remove them before matching.
  const text = raw.replace(HIDDEN_CHARS, '');
  const lower = ` ${text.toLowerCase()} `;

  const emails = uniq(text.match(EMAIL_RE) ?? []);
  const upiIds = uniq((text.match(UPI_RE) ?? []).filter((u) => !emails.some((e) => e.startsWith(u))));
  // Skip "links" that are really the name part of a UPI ID or email (followed by "@").
  const urls = uniq(
    [...text.matchAll(URL_RE)]
      .filter((m) => text[(m.index ?? 0) + m[0].length] !== '@' && text[(m.index ?? 0) - 1] !== '@')
      .map((m) => m[0].replace(/[.,;:!?]+$/, '')),
  ).slice(0, 5);
  const phones = uniq(
    (text.match(PHONE_RE) ?? [])
      .map((p) => p.replace(/[^\d+]/g, ''))
      .filter((p) => p.replace('+', '').length >= 10 && p.replace('+', '').length <= 13),
  ).slice(0, 5);

  const injection = scanForInjection(text);
  const urgencyCues = findWords(lower, URGENCY);
  const authorityClaims = findWords(lower, AUTHORITIES);
  const asksForSecrets = findWords(lower, SECRETS);
  const remoteAccessApps = findWords(lower, REMOTE_APPS);
  const mentionsApk = /\.apk\b|install (this|the) app/i.test(text);

  const indicatorCount = urls.length + phones.length + upiIds.length;
  const complexity = Math.min(3, (indicatorCount > 0 ? 1 : 0) + (indicatorCount > 2 ? 1 : 0) + (authorityClaims.length + urgencyCues.length > 2 ? 1 : 0));

  return {
    urls,
    phones,
    upiIds,
    emails,
    amounts: uniq(text.match(AMOUNT_RE) ?? []).slice(0, 5),
    urgencyCues,
    authorityClaims,
    asksForSecrets,
    remoteAccessApps,
    mentionsApk,
    hiddenCharacters,
    injection,
    complexity,
  };
}

/** Compact text version of the pre-scan for the model prompt (keeps tokens low). */
export function preScanForPrompt(p: PreScan): string {
  const line = (k: string, v: string[] | number | boolean) =>
    Array.isArray(v) ? `${k}: ${v.length ? v.join(', ') : 'none'}` : `${k}: ${v}`;
  return [
    line('links', p.urls),
    line('phone_numbers', p.phones),
    line('upi_ids', p.upiIds),
    line('emails', p.emails),
    line('amounts', p.amounts),
    line('urgency_cues', p.urgencyCues),
    line('authority_claims', p.authorityClaims),
    line('mentions_sensitive_terms', p.asksForSecrets),
    line('remote_access_apps', p.remoteAccessApps),
    line('mentions_apk_install', p.mentionsApk),
    line('hidden_zero_width_characters', p.hiddenCharacters),
    `ai_manipulation_attempt: ${p.injection.detected ? `YES (${p.injection.reasons.join('; ')})` : 'no'}`,
  ].join('\n');
}
