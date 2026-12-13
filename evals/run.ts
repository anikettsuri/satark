/**
 * Accuracy eval: runs every labelled example (real and scam) and reports
 *   - scams caught      (scam message -> "scam" or "suspicious")
 *   - false alarms      (real message -> anything but "likely_safe")
 * for two systems: the rule-based baseline (no AI) and the full agent.
 *
 *   npm run eval                 # baseline + agent (uses whatever model .env.local configures)
 *   npm run eval -- --baseline   # baseline only, instant, no network
 *
 * The agent run is sequential with a pause between cases (EVAL_DELAY_MS,
 * default 4000) to stay inside free-tier requests-per-minute limits.
 */
import { readUIMessageStream } from 'ai';
import { ruleBasedVerdict } from '../src/backend/agent/fallback';
import { availableModels } from '../src/backend/agent/models';
import { investigate } from '../src/backend/agent/run';
import type { SatarkUIMessage } from '../src/backend/agent/types';
import { assessLegitimacy } from '../src/backend/legitimacy';
import { preScan } from '../src/backend/prescan';
import { EVAL_ONLY, SAMPLES, type Sample } from '../src/backend/samples';

type Verdict = 'scam' | 'suspicious' | 'likely_safe';
const CASES: Sample[] = [...SAMPLES, ...EVAL_ONLY];

function baseline(c: Sample): Verdict {
  const scan = preScan(`${c.sender ?? ''}\n${c.text}`);
  return ruleBasedVerdict(c.text, scan, assessLegitimacy(c.text, scan, c.sender)).verdict;
}

async function agent(c: Sample): Promise<Verdict | 'error'> {
  const user: SatarkUIMessage = { id: `eval-${c.id}`, role: 'user', metadata: { sender: c.sender, language: 'English' }, parts: [{ type: 'text', text: c.text }] };
  let last: SatarkUIMessage | undefined;
  const stream = investigate({ messages: [user], userId: 'eval', abortSignal: AbortSignal.timeout(60_000) });
  for await (const m of readUIMessageStream<SatarkUIMessage>({ stream })) last = m;
  for (const p of last?.parts ?? []) {
    if (p.type === 'tool-submit_verdict' && p.state === 'output-available' && !('error' in (p.output as object))) return (p.output as { verdict: Verdict }).verdict;
    if (p.type === 'data-fallback') return p.data.verdict.verdict;
  }
  return 'error';
}

const correct = (c: Sample, v: string) => (c.expected === 'scam' ? v === 'scam' || v === 'suspicious' : v === 'likely_safe');

function summary(name: string, results: { c: Sample; v: string }[]) {
  const scams = results.filter((r) => r.c.expected === 'scam');
  const real = results.filter((r) => r.c.expected === 'safe');
  const caught = scams.filter((r) => correct(r.c, r.v)).length;
  const falseAlarms = real.filter((r) => !correct(r.c, r.v)).length;
  console.log(
    `${name.padEnd(10)} scams caught ${caught}/${scams.length}  |  real messages marked safe ${real.length - falseAlarms}/${real.length}  |  false alarms ${falseAlarms}  |  accuracy ${Math.round((100 * results.filter((r) => correct(r.c, r.v)).length) / results.length)}%`,
  );
}

async function main() {
  const baselineOnly = process.argv.includes('--baseline');
  const models = availableModels();
  const runAgent = !baselineOnly && models.length > 0;
  const delay = Number(process.env.EVAL_DELAY_MS ?? (models[0]?.label.startsWith('mock/') ? 0 : 4000));

  const rows: { c: Sample; base: Verdict; agent?: string }[] = [];
  for (const c of CASES) {
    const row: (typeof rows)[number] = { c, base: baseline(c) };
    if (runAgent) {
      row.agent = await agent(c).catch(() => 'error');
      if (delay) await new Promise((r) => setTimeout(r, delay));
    }
    rows.push(row);
    const mark = (v?: string) => (v === undefined ? '' : `${correct(c, v) ? '✓' : '✗'} ${v}`);
    console.log(`${c.expected.padEnd(5)} ${c.label.padEnd(22)} baseline: ${mark(row.base).padEnd(16)} ${runAgent ? `agent: ${mark(row.agent)}` : ''}`);
  }

  console.log('');
  summary('baseline', rows.map((r) => ({ c: r.c, v: r.base })));
  if (runAgent) summary(`agent`, rows.map((r) => ({ c: r.c, v: r.agent! })));
  if (runAgent) console.log(`(agent model: ${models.map((m) => m.label).join(' -> ')})`);
  else if (!baselineOnly) console.log('(agent skipped: no model configured in .env.local)');
}

main();
