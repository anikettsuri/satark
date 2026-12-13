import { tool } from 'ai';
import { z } from 'zod';
import { parse } from 'tldts';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import type { PreScan } from '../prescan';
import { getStore } from '../store';
import { inspectLink } from '../tools/link';
import { analyseBrand, checkDomain } from '../tools/domain';
import { checkPhone, checkUpi } from '../tools/phone-upi';
import { searchScamPatterns } from '../tools/patterns';
import { addReport } from '../tools/community';
import type { Legitimacy } from '../legitimacy';
import { applyGuardrails, VerdictSchema, type GuardedVerdict, type HardSignals } from './verdict';

/**
 * Per-request state shared by the tools. It lets the tools enforce rules the
 * model cannot override: call limits, grounding of the verdict, and "you can
 * only report indicators this investigation actually found".
 */
export interface RunState {
  userId: string;
  messageText: string;
  preScan: PreScan;
  legit?: Legitimacy;
  toolsUsed: Set<string>;
  counts: Record<string, number>;
  hard: HardSignals;
  found: { domain: Set<string>; phone: Set<string>; upi: Set<string> };
  verdict?: GuardedVerdict;
}

const LIMITS: Record<string, number> = {
  inspect_link: 4,
  check_domain: 5,
  check_phone: 3,
  check_upi: 3,
  search_scam_patterns: 3,
  submit_verdict: 1,
};

export const registrable = (hostOrUrl: string) => {
  const host = hostOrUrl.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
  return parse(host).domain ?? host;
};
export const toE164 = (phone: string) => parsePhoneNumberFromString(phone, 'IN')?.number ?? phone;

export function createRunState(userId: string, messageText: string, preScan: PreScan, legit?: Legitimacy): RunState {
  return {
    userId,
    messageText,
    preScan,
    legit,
    toolsUsed: new Set(),
    counts: {},
    hard: { impersonation: false, phishingForm: false, newDomain: false, communityReported: false },
    found: {
      domain: new Set(preScan.urls.map(registrable)),
      phone: new Set(preScan.phones.map(toE164)),
      upi: new Set(preScan.upiIds.map((u) => u.toLowerCase())),
    },
  };
}

/** Counts a call; returns an error object instead of running when over the limit. */
function guard(state: RunState, name: string): { error: string } | null {
  state.counts[name] = (state.counts[name] ?? 0) + 1;
  if (state.counts[name] > (LIMITS[name] ?? 3)) {
    return { error: `Limit reached: ${name} can be called at most ${LIMITS[name]} times per investigation. Use the evidence you already have.` };
  }
  state.toolsUsed.add(name);
  return null;
}

export function createAgentTools(state: RunState) {
  return {
    inspect_link: tool({
      description:
        'Safely open a link from the message (without running scripts) and follow its redirects. Returns the final URL and domain, HTTP status, page title, whether the page asks for sensitive data (OTP, card, PIN, password) and whether it downloads an APK.',
      inputSchema: z.object({ url: z.string().min(4).max(500).describe('A link exactly as it appears in the message') }),
      execute: async ({ url }) => {
        const blocked = guard(state, 'inspect_link');
        if (blocked) return blocked;
        const r = await inspectLink(url);
        if (r.finalDomain) state.found.domain.add(r.finalDomain);
        // A login form on the company's own site (e.g. amazon.in sign-in) is normal;
        // the same form on any other domain is phishing.
        const official = r.finalDomain ? analyseBrand(r.finalDomain).isOfficialDomainOf !== null : false;
        if (r.asksForSensitiveData.length && !official) state.hard.phishingForm = true;
        return r;
      },
    }),

    check_domain: tool({
      description:
        'Look up a domain: registration date and age (RDAP), registrar, whether it resolves, whether it is the official domain of a known brand or a look-alike impersonating one, risky domain ending, and how many Satark users reported it.',
      inputSchema: z.object({ domain: z.string().min(3).max(253).describe('Domain or hostname, e.g. "sbi-kyc-update.top"') }),
      execute: async ({ domain }) => {
        const blocked = guard(state, 'check_domain');
        if (blocked) return blocked;
        const r = await checkDomain(domain);
        state.found.domain.add(r.registrableDomain);
        // A look-alike name is only hard evidence when the domain is young, of unknown
        // age, or on a throwaway TLD. "mantra.com" (decades old) is not a Myntra scam.
        if (r.impersonates && (r.ageDays === null || r.ageDays < 365 || r.suspiciousTld)) state.hard.impersonation = true;
        if (r.ageDays !== null && r.ageDays < 30) state.hard.newDomain = true;
        if (r.communityReports >= 3) state.hard.communityReported = true;
        return r;
      },
    }),

    check_phone: tool({
      description:
        'Analyse a phone number: country, line type (mobile, VoIP, toll-free), India-specific numbering rules (TRAI 1600/140 series), and community scam reports.',
      inputSchema: z.object({ phone: z.string().min(6).max(25) }),
      execute: async ({ phone }) => {
        const blocked = guard(state, 'check_phone');
        if (blocked) return blocked;
        const r = await checkPhone(phone);
        if (r.e164) state.found.phone.add(r.e164);
        if (r.communityReports >= 3) state.hard.communityReported = true;
        return r;
      },
    }),

    check_upi: tool({
      description: 'Analyse a UPI ID (VPA): payment app/bank handle, suspicious naming (refund, kyc, support...), and community scam reports.',
      inputSchema: z.object({ upiId: z.string().min(3).max(100).describe('e.g. "refund.help@ybl"') }),
      execute: async ({ upiId }) => {
        const blocked = guard(state, 'check_upi');
        if (blocked) return blocked;
        const r = await checkUpi(upiId);
        if (r.communityReports >= 3) state.hard.communityReported = true;
        return r;
      },
    }),

    search_scam_patterns: tool({
      description:
        'Search a knowledge base of known Indian fraud patterns (digital arrest, KYC update, parcel re-delivery, task jobs, UPI collect, fake e-challan APK, etc.) built from official advisories. Returns the best matches, a `sufficient` flag and a hint. If not sufficient, refine the query once.',
      inputSchema: z.object({
        query: z.string().min(3).max(300).describe('Describe what the message claims and what it asks the victim to do'),
      }),
      execute: async ({ query }) => {
        const blocked = guard(state, 'search_scam_patterns');
        if (blocked) return blocked;
        return searchScamPatterns(query, 2);
      },
    }),

    submit_verdict: tool({
      description:
        'Submit the final, structured verdict. Call exactly once, after investigating. Each red flag and reassuring signal must cite the tool that found it.',
      inputSchema: VerdictSchema,
      execute: async (verdict) => {
        const blocked = guard(state, 'submit_verdict');
        if (blocked) return blocked;
        const guarded = applyGuardrails(verdict, state);
        state.verdict = guarded;
        await saveHistory(state, guarded).catch(() => {});
        return guarded;
      },
    }),

    report_scam: tool({
      description:
        'Add confirmed scam indicators (domains, phone numbers, UPI IDs) to the shared community blocklist so other users get warned. Only use after a "scam" verdict, only with indicators found in this investigation. Requires the user\'s approval.',
      inputSchema: z.object({
        category: z.string().min(2).max(60).describe('Scam pattern id or short name'),
        indicators: z
          .array(z.object({ type: z.enum(['domain', 'phone', 'upi']), value: z.string().min(3).max(253) }))
          .min(1)
          .max(8),
        reason: z.string().min(5).max(200).describe('One sentence shown to the user explaining why'),
      }),
      execute: async ({ category, indicators }) => {
        // Guardrail: never let the model (or an injected instruction) report an
        // innocent number that did not appear in this investigation.
        const accepted: { type: 'domain' | 'phone' | 'upi'; value: string }[] = [];
        const rejected: string[] = [];
        for (const ind of indicators) {
          const value = ind.type === 'domain' ? registrable(ind.value) : ind.type === 'phone' ? toE164(ind.value) : ind.value.toLowerCase();
          if (state.found[ind.type].has(value)) accepted.push({ type: ind.type, value });
          else rejected.push(ind.value);
        }
        const results = await Promise.all(accepted.map((a) => addReport(a.type, a.value, category, state.userId)));
        return {
          reported: results.filter((r) => !r.duplicate).map((r) => ({ type: r.type, value: r.value, totalReports: r.total })),
          alreadyReportedByYou: results.filter((r) => r.duplicate).map((r) => r.value),
          rejectedNotFoundInInvestigation: rejected,
        };
      },
    }),
  };
}

export type SatarkTools = ReturnType<typeof createAgentTools>;

export interface HistoryItem {
  id: string;
  at: string;
  snippet: string;
  verdict: GuardedVerdict['verdict'];
  riskScore: number;
  headline: string;
  scamType: string | null;
}

async function saveHistory(state: RunState, v: GuardedVerdict) {
  const item: HistoryItem = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    snippet: state.messageText.replace(/\s+/g, ' ').slice(0, 90),
    verdict: v.verdict,
    riskScore: v.riskScore,
    headline: v.headline,
    scamType: v.scamType,
  };
  await getStore().pushCapped(`history:${state.userId}`, item, 20);
}
