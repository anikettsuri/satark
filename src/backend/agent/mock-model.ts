import { simulateReadableStream } from 'ai';
import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart } from '@ai-sdk/provider';

/**
 * A scripted, deterministic stand-in for the LLM, used ONLY by tests and for
 * local UI development without an API key (SATARK_MOCK_MODEL=1, never in
 * production). It follows the same protocol as a real model: it reads the
 * prompt and tool results, then emits tool calls, so the real agent loop,
 * tools, guardrails and UI are all exercised end to end.
 */

type ToolResult = { toolName: string; value: Record<string, unknown> };

function readPrompt(options: LanguageModelV4CallOptions) {
  let userText = '';
  const results: ToolResult[] = [];
  for (const msg of options.prompt) {
    if (msg.role === 'user' && !userText) {
      userText = msg.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n');
    }
    if (msg.role === 'tool') {
      for (const part of msg.content) {
        if (part.type === 'tool-result') {
          const out = part.output as { type: string; value?: unknown };
          results.push({ toolName: part.toolName, value: (out?.value ?? {}) as Record<string, unknown> });
        }
      }
    }
  }
  return { userText, results };
}

const listLine = (text: string, key: string) => {
  const line = text.split('\n').find((l) => l.startsWith(`${key}:`)) ?? '';
  const value = line.slice(key.length + 1).trim();
  return !value || value === 'none' ? [] : value.split(', ');
};

let callCounter = 0;
const call = (toolName: string, input: unknown): LanguageModelV4StreamPart => ({
  type: 'tool-call',
  toolCallId: `mock-${++callCounter}`,
  toolName,
  input: JSON.stringify(input),
});

function plan(options: LanguageModelV4CallOptions): { text?: string; calls: LanguageModelV4StreamPart[] } {
  const { userText, results } = readPrompt(options);
  const has = (name: string) => results.some((r) => r.toolName === name);
  const links = listLine(userText, 'links');
  const phones = listLine(userText, 'phone_numbers');
  const upis = listLine(userText, 'upi_ids');
  const message = userText.split('---\n')[1]?.split('\n</untrusted_message')[0] ?? '';

  if (options.toolChoice?.type === 'tool' || (!has('submit_verdict') && results.length > 0 && has('search_scam_patterns') && (has('check_domain') || links.length === 0))) {
    return { calls: [call('submit_verdict', buildVerdict(userText, results))] };
  }
  if (results.length === 0) {
    return {
      text: `I'll check ${[links.length && `${links.length} link(s)`, phones.length && `${phones.length} number(s)`, upis.length && `${upis.length} UPI ID(s)`].filter(Boolean).join(', ') || 'the wording'} and compare it with known scam patterns.`,
      calls: [
        ...links.map((url) => call('inspect_link', { url })),
        ...phones.map((phone) => call('check_phone', { phone })),
        ...upis.map((upiId) => call('check_upi', { upiId })),
        call('search_scam_patterns', { query: message.slice(0, 200) || 'suspicious message' }),
      ],
    };
  }
  if (!has('check_domain') && links.length) {
    const domains = new Set<string>();
    for (const r of results.filter((x) => x.toolName === 'inspect_link')) {
      domains.add(String(r.value.finalDomain ?? String(r.value.inputUrl ?? '').replace(/^[a-z]+:\/\//i, '').split('/')[0]));
    }
    return { calls: [...domains].map((domain) => call('check_domain', { domain })) };
  }
  const verdict = results.find((r) => r.toolName === 'submit_verdict')?.value;
  if (verdict?.verdict === 'scam' && !has('report_scam')) {
    const indicators = [
      ...results.filter((r) => r.toolName === 'check_domain').map((r) => ({ type: 'domain', value: String(r.value.registrableDomain) })),
      ...results.filter((r) => r.toolName === 'check_phone' && r.value.e164).map((r) => ({ type: 'phone', value: String(r.value.e164) })),
      ...results.filter((r) => r.toolName === 'check_upi').map((r) => ({ type: 'upi', value: String(r.value.vpa) })),
    ].slice(0, 8);
    if (indicators.length) {
      return { calls: [call('report_scam', { category: String(verdict.scamType ?? 'scam'), indicators, reason: 'These indicators were used in a confirmed scam message.' })] };
    }
  }
  return { text: has('report_scam') ? 'Done. Thank you for helping protect other users.' : 'Investigation complete.', calls: [] };
}

function buildVerdict(userText: string, results: ToolResult[]) {
  const flags: { finding: string; source: string; severity: string }[] = [];
  let score = 10;
  for (const r of results) {
    const v = r.value;
    if (r.toolName === 'check_domain' && v.impersonates) {
      flags.push({ finding: `${v.registrableDomain} imitates ${(v.impersonates as { brand: string }).brand}`, source: 'check_domain', severity: 'high' });
      score += 40;
    }
    if (r.toolName === 'check_domain' && v.suspiciousTld) {
      flags.push({ finding: `${v.registrableDomain} uses a throwaway domain ending`, source: 'check_domain', severity: 'medium' });
      score += 10;
    }
    if (r.toolName === 'check_phone' && v.isIndian === false) {
      flags.push({ finding: `Phone number is from ${v.country}`, source: 'check_phone', severity: 'high' });
      score += 20;
    }
    if (r.toolName === 'check_upi' && Array.isArray(v.suspiciousName) && v.suspiciousName.length) {
      flags.push({ finding: `UPI ID ${v.vpa} is named "${v.suspiciousName.join(', ')}"`, source: 'check_upi', severity: 'high' });
      score += 20;
    }
  }
  const pattern = results.find((r) => r.toolName === 'search_scam_patterns')?.value as { matches?: { id: string; title: string }[]; sufficient?: boolean } | undefined;
  const top = pattern?.sufficient ? pattern.matches?.[0] : undefined;
  // The knowledge base also describes what *genuine* messages look like.
  const looksGenuine = top?.id === 'legitimate_bank_alert';
  const match = looksGenuine ? undefined : top;
  const reassuring: { finding: string; source: string; severity: string }[] = [];
  if (looksGenuine) {
    reassuring.push({ finding: `Matches how genuine messages look: ${top!.title}`, source: 'search_scam_patterns', severity: 'low' });
  }
  if (match) {
    flags.push({ finding: `Matches the known pattern: ${match.title}`, source: 'search_scam_patterns', severity: 'high' });
    score += 25;
  }
  if (/authority_claims: (?!none)/.test(userText)) {
    flags.push({ finding: 'Claims to be from an authority (police, bank, courier, government)', source: 'pre_scan', severity: 'medium' });
    score += 10;
  }
  if (/urgency_cues: (?!none)/.test(userText)) {
    flags.push({ finding: 'Pressures you with a deadline', source: 'pre_scan', severity: 'medium' });
    score += 10;
  }
  score = Math.min(98, score);
  const verdict = score >= 70 ? 'scam' : score >= 35 ? 'suspicious' : 'likely_safe';
  return {
    verdict,
    riskScore: score,
    scamType: match?.id ?? null,
    headline: verdict === 'scam' ? 'This is a scam. Do not click, call or pay.' : verdict === 'suspicious' ? 'This looks suspicious. Verify before acting.' : 'No scam signs found. This looks like a genuine message.',
    explanation: `The investigation found ${flags.length} warning sign(s). (Scripted mock model for local development.)`,
    redFlags: flags.slice(0, 8),
    reassuringSignals: reassuring,
    whatToDoNow: verdict === 'likely_safe' ? ['No action needed, but never share OTPs.'] : ['Do not click the link or share any OTP.', 'Block the sender.', 'Report at cybercrime.gov.in or call 1930 if you lost money.'],
  };
}

export function createMockModel(): LanguageModelV4 {
  const usage = {
    inputTokens: { total: 900, noCache: 900, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 120, text: 120, reasoning: undefined },
  };
  return {
    specificationVersion: 'v4',
    provider: 'mock',
    modelId: 'scripted-agent',
    supportedUrls: {},
    async doGenerate() {
      throw new Error('Mock model supports streaming only');
    },
    async doStream(options) {
      const { text, calls } = plan(options);
      const chunks: LanguageModelV4StreamPart[] = [{ type: 'stream-start', warnings: [] }];
      if (text) {
        chunks.push({ type: 'text-start', id: 't1' });
        for (const word of text.split(/(?<= )/)) chunks.push({ type: 'text-delta', id: 't1', delta: word });
        chunks.push({ type: 'text-end', id: 't1' });
      }
      chunks.push(...calls);
      chunks.push({ type: 'finish', usage, finishReason: { unified: calls.length ? 'tool-calls' : 'stop', raw: undefined } });
      return { stream: simulateReadableStream({ chunks, initialDelayInMs: Number(process.env.SATARK_MOCK_DELAY_MS ?? 350), chunkDelayInMs: 25 }) };
    },
  };
}
