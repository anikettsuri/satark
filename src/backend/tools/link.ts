import { getDomain } from 'tldts';
import { assertPublicHost, normaliseUrl, UnsafeUrlError } from '../guardrails/ssrf';
import { sanitizeWebText } from '../guardrails/injection';
import { URL_SHORTENERS } from '../knowledge/brands';

/**
 * inspect_link: safely follows a link the way a victim's phone would, without
 * running any JavaScript, and reports where it really ends up.
 *
 * Safety: every hop is SSRF-checked, only GET, 5 s timeout per hop, max 5 hops,
 * at most 150 KB of HTML read, and only a sanitised <title> leaves this function.
 */

export interface LinkReport {
  ok: boolean;
  inputUrl: string;
  finalUrl?: string;
  finalDomain?: string;
  hops: { url: string; status: number }[];
  usedShortener: boolean;
  httpStatus?: number;
  usesHttps?: boolean;
  pageTitle?: string | null;
  titleHasAiInstructions?: boolean;
  asksForSensitiveData: string[];
  isApkDownload?: boolean;
  error?: string;
  errorCode?: string;
}

const MAX_HOPS = 5;
const MAX_BYTES = 150_000;
const SENSITIVE_FIELDS: [RegExp, string][] = [
  [/type=["']?password/i, 'password'],
  [/\b(otp|one.?time)/i, 'OTP'],
  [/\bcvv|cvc\b/i, 'card CVV'],
  [/card.?(number|no)|cardnumber|\bccnum/i, 'card number'],
  [/\b(upi.?pin|mpin|atm.?pin)\b/i, 'PIN'],
  [/aadhaar|aadhar/i, 'Aadhaar'],
  [/\bpan.?(card|number|no)\b/i, 'PAN'],
  [/net.?banking|user.?id/i, 'net-banking login'],
];

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c))).subarray(0, MAX_BYTES));
}

export async function inspectLink(rawUrl: string): Promise<LinkReport> {
  const report: LinkReport = { ok: false, inputUrl: rawUrl, hops: [], usedShortener: false, asksForSensitiveData: [] };
  try {
    let url = normaliseUrl(rawUrl);
    report.usedShortener = URL_SHORTENERS.has(url.hostname.replace(/^www\./, ''));

    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      await assertPublicHost(url.hostname);
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
        headers: {
          // Look like a phone browser: many phishing kits hide from obvious bots.
          'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        },
      });
      report.hops.push({ url: url.toString(), status: res.status });

      const location = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && location) {
        if (hop === MAX_HOPS) throw new UnsafeUrlError('TOO_MANY_REDIRECTS', 'More than 5 redirects');
        url = normaliseUrl(new URL(location, url).toString());
        continue;
      }

      report.ok = true;
      report.httpStatus = res.status;
      report.finalUrl = url.toString();
      report.finalDomain = getDomain(url.hostname) ?? url.hostname;
      report.usesHttps = url.protocol === 'https:';

      const type = res.headers.get('content-type') ?? '';
      const disposition = res.headers.get('content-disposition') ?? '';
      report.isApkDownload = /android\.package-archive/i.test(type) || /\.apk/i.test(disposition) || /\.apk$/i.test(url.pathname);

      if (type.includes('html')) {
        const html = await readLimited(res);
        const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
        const clean = sanitizeWebText(title);
        report.pageTitle = clean.text;
        report.titleHasAiInstructions = clean.injection;
        const formHtml = (html.match(/<form[\s\S]*?<\/form>/gi) ?? []).join(' ') + ' ' + (html.match(/<input[^>]*>/gi) ?? []).join(' ');
        report.asksForSensitiveData = SENSITIVE_FIELDS.filter(([re]) => re.test(formHtml)).map(([, label]) => label);
      } else {
        await res.body?.cancel().catch(() => {});
      }
      break;
    }
  } catch (err) {
    report.ok = false;
    if (err instanceof UnsafeUrlError) {
      report.errorCode = err.code;
      report.error = err.message;
    } else if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      report.errorCode = 'TIMEOUT';
      report.error = 'The site did not respond within 5 seconds';
    } else {
      report.errorCode = 'FETCH_FAILED';
      report.error = 'Could not connect to the site (it may be offline, blocked or taken down)';
    }
  }
  return report;
}
