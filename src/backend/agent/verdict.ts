import { z } from 'zod';
import type { Legitimacy } from '../legitimacy';
import type { PreScan } from '../prescan';

/**
 * The verdict is the agent's structured output. The model must produce it by
 * calling submit_verdict, so the SDK validates it against this Zod schema before
 * our code ever sees it. Then `applyGuardrails` validates the *content*.
 */

export const EVIDENCE_SOURCES = ['pre_scan', 'inspect_link', 'check_domain', 'check_phone', 'check_upi', 'search_scam_patterns'] as const;

const Evidence = z.object({
  finding: z.string().min(3).max(200).describe('One concrete finding in plain language, e.g. "Domain was registered 3 days ago"'),
  source: z.enum(EVIDENCE_SOURCES).describe('Which tool (or pre_scan) produced this finding'),
  severity: z.enum(['low', 'medium', 'high']),
});

export const VerdictSchema = z.object({
  verdict: z.enum(['scam', 'suspicious', 'likely_safe']),
  riskScore: z.number().int().min(0).max(100).describe('0 = clearly safe, 100 = certainly a scam'),
  scamType: z.string().max(60).nullable().describe('id of the best matching scam pattern (e.g. "kyc_update"), or null'),
  headline: z.string().min(5).max(160).describe('One short sentence a non-technical person understands'),
  explanation: z.string().min(10).max(800).describe('2-4 sentences explaining the verdict, citing the evidence'),
  redFlags: z.array(Evidence).max(8),
  reassuringSignals: z.array(Evidence).max(5),
  whatToDoNow: z.array(z.string().min(3).max(220)).min(1).max(5).describe('Concrete next steps, most important first'),
});

export type Verdict = z.infer<typeof VerdictSchema>;
export type GuardedVerdict = Verdict & { guardrailNotes: string[] };

const BANDS = { scam: [70, 100], suspicious: [35, 69], likely_safe: [0, 34] } as const;

export interface HardSignals {
  /** a link or domain impersonates a brand */
  impersonation: boolean;
  /** a page asks for OTP / card / PIN / password on a non-official domain */
  phishingForm: boolean;
  /** domain registered in the last 30 days */
  newDomain: boolean;
  /** indicators previously reported by >= 3 users */
  communityReported: boolean;
}

/**
 * Deterministic output guardrails. The LLM is good at weighing evidence, but
 * these rules are non-negotiable, so code enforces them, not the prompt:
 *   1. Grounding: a red flag must come from a tool that actually ran.
 *   2. Injection: a message that tries to instruct an AI can never be "likely_safe".
 *   3. Hard evidence: impersonation, phishing forms or community reports block "likely_safe".
 *   4. Proof for "scam": it needs at least one strong, verified red flag.
 *   5. No false alarms on normal messages: a message with no links, payment or
 *      OTP requests and no pressure is "likely_safe" unless a tool found hard evidence.
 *   6. Reassuring facts found by code are always shown.
 *   7. Consistency: the score must fall inside the band of the chosen verdict.
 */
export function applyGuardrails(
  v: Verdict,
  ctx: { preScan: PreScan; toolsUsed: Set<string>; hard: HardSignals; legit?: Legitimacy },
): GuardedVerdict {
  const notes: string[] = [];
  const out: Verdict = structuredClone(v);

  const grounded = (e: { source: string }) => e.source === 'pre_scan' || ctx.toolsUsed.has(e.source);
  const droppedFlags = out.redFlags.filter((e) => !grounded(e)).length;
  const droppedSafe = out.reassuringSignals.filter((e) => !grounded(e)).length;
  out.redFlags = out.redFlags.filter(grounded);
  out.reassuringSignals = out.reassuringSignals.filter(grounded);
  if (droppedFlags + droppedSafe > 0) notes.push(`Removed ${droppedFlags + droppedSafe} claim(s) not backed by a tool that actually ran.`);

  if (ctx.preScan.injection.detected) {
    if (!out.redFlags.some((f) => /ai|manipulat|instruct/i.test(f.finding))) {
      out.redFlags.unshift({ finding: 'The message contains hidden instructions aimed at AI scam checkers', source: 'pre_scan', severity: 'high' });
    }
    if (out.verdict === 'likely_safe') {
      out.verdict = 'suspicious';
      out.riskScore = Math.max(out.riskScore, 70);
      notes.push('Overrode "likely safe": the message tries to manipulate AI scanners.');
    }
  }

  const hardReasons = [
    ctx.hard.impersonation && 'a link impersonates a known brand',
    ctx.hard.phishingForm && 'a linked page asks for sensitive data',
    ctx.hard.communityReported && 'its indicators were reported by other users',
  ].filter(Boolean) as string[];
  if (hardReasons.length && out.verdict === 'likely_safe') {
    out.verdict = 'suspicious';
    notes.push(`Overrode "likely safe" because ${hardReasons.join(' and ')}.`);
  }

  // 3b. Asking for an OTP, PIN, password or card details is never normal: banks,
  //     companies and government offices never ask for them.
  if (ctx.legit?.asksToShareSecret) {
    const finding = 'Asks you to share an OTP, PIN, password or card details. Banks, companies and the police never ask for these.';
    if (!out.redFlags.some((f) => f.finding === finding)) out.redFlags.unshift({ finding, source: 'pre_scan', severity: 'high' });
    out.redFlags = out.redFlags.slice(0, 8);
    if (out.verdict === 'likely_safe') {
      out.verdict = 'suspicious';
      out.riskScore = Math.max(out.riskScore, 65);
      out.headline = 'Warning: this message asks for your OTP or PIN. Do not share it.';
      out.whatToDoNow = ['Do not share any OTP, PIN or password.', 'If it claims to be your bank, call the number on the back of your card.', ...out.whatToDoNow].slice(0, 5);
      notes.push('Overrode "likely safe" because the message asks you to share an OTP, PIN, password or card details.');
    }
  }

  const anyHard = hardReasons.length > 0 || ctx.hard.newDomain;
  // A scam-pattern match describes the *story*; on its own it is not proof. Proof is
  // something a tool verified about the link, domain, number or UPI ID.
  const strongToolFlag = out.redFlags.some((f) => f.severity === 'high' && f.source !== 'pre_scan' && f.source !== 'search_scam_patterns');
  const strongFlag = out.redFlags.some((f) => f.severity === 'high');

  // 4. A "scam" verdict must be backed by at least one strong, verified red flag.
  if (out.verdict === 'scam' && !strongFlag && !anyHard && !ctx.preScan.injection.detected && !ctx.legit?.asksToShareSecret) {
    out.verdict = 'suspicious';
    out.headline = 'Be careful: this has some warning signs, but no hard proof of a scam.';
    notes.push('Lowered "scam" to "suspicious": no strong, verified red flag was found.');
  }

  // 5. A normal or verified-business message must not be called a scam just because the model is cautious.
  const plain = ctx.legit?.plainConversation ?? false;
  const business = ctx.legit?.trustedBusinessMessage ?? false;
  if ((plain || business) && out.verdict !== 'likely_safe' && !anyHard && !strongToolFlag && !ctx.preScan.injection.detected) {
    out.verdict = 'likely_safe';
    out.riskScore = Math.min(out.riskScore, 15);
    out.scamType = null;
    out.headline = plain ? 'This looks like a normal message. No scam signs found.' : 'This looks like a genuine message from a registered business.';
    out.explanation = plain
      ? 'The message has no links, asks for no payment, OTP or PIN, and uses no pressure or threats, so there is nothing a scammer could use against you here.'
      : 'It comes from a registered business sender ID, any links go to the official website, and it asks for no payment, OTP or PIN.';
    out.redFlags = out.redFlags.filter((f) => f.severity !== 'high');
    out.whatToDoNow = [
      'No action needed.',
      'If this sender later asks for money, an OTP or to click a link, confirm by calling them on a number you already know.',
    ];
    notes.push(plain ? 'Treated as a normal message: no links, payment or OTP requests, or pressure tactics.' : 'Treated as a genuine business message: registered sender ID, official links only, no risky requests.');
  }

  // 6. Always show the reassuring facts that code found.
  for (const signal of ctx.legit?.signals ?? []) {
    if (out.reassuringSignals.length >= 5) break;
    if (!out.reassuringSignals.some((r) => r.finding === signal)) out.reassuringSignals.push({ finding: signal, source: 'pre_scan', severity: 'low' });
  }

  const [lo, hi] = BANDS[out.verdict];
  if (out.riskScore < lo || out.riskScore > hi) {
    const fixed = Math.min(hi, Math.max(lo, out.riskScore));
    notes.push(`Adjusted risk score ${out.riskScore} -> ${fixed} to match the "${out.verdict}" verdict.`);
    out.riskScore = fixed;
  }

  return { ...out, guardrailNotes: notes };
}
