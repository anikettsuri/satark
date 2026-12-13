'use client';

import { Activity, ChevronDown, Cpu } from 'lucide-react';
import { useState } from 'react';
import type { TraceData } from '@/backend/agent/types';
import { Badge, Card, cn } from './ui';

/** Observability: every LLM call and tool execution, with tokens and latency. */
export function TracePanel({ traces }: { traces: TraceData[] }) {
  const [open, setOpen] = useState(false);
  if (traces.length === 0) return null;

  const calls = traces.flatMap((t) => t.calls);
  const tools = traces.flatMap((t) => t.tools);
  const fallbacks = traces.flatMap((t) => t.fallbacks);
  const tokensIn = calls.reduce((n, c) => n + c.inputTokens, 0);
  const tokensOut = calls.reduce((n, c) => n + c.outputTokens, 0);
  const cached = calls.reduce((n, c) => n + c.cachedTokens, 0);
  const totalMs = traces.reduce((n, t) => n + t.totalMs, 0);
  const maxTool = Math.max(1, ...tools.map((t) => t.ms));
  const status = traces[traces.length - 1].status;

  return (
    <Card className="overflow-hidden">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
        <Activity className="h-4 w-4 text-blue-600" />
        <span className="text-sm font-semibold text-slate-900">Agent trace</span>
        <span className="hidden text-[12px] text-slate-500 sm:inline">
          {calls.length} LLM calls · {tools.length} tool calls · {(tokensIn + tokensOut).toLocaleString()} tokens · {(totalMs / 1000).toFixed(1)}s
        </span>
        <Badge tone={status === 'done' ? 'emerald' : status === 'running' ? 'brand' : status === 'stopped' ? 'slate' : 'amber'} className="ml-auto">
          {status}
        </Badge>
        <ChevronDown className={cn('h-4 w-4 text-slate-400 transition', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="border-t border-slate-100 px-5 pb-5 pt-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Input tokens', tokensIn.toLocaleString()],
              ['Output tokens', tokensOut.toLocaleString()],
              ['Cached tokens', cached.toLocaleString()],
              ['Step budget', String(traces[0].stepBudget)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[11px] text-slate-500">{k}</p>
                <p className="text-base font-semibold tabular-nums text-slate-900">{v}</p>
              </div>
            ))}
          </div>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Model routing</p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-slate-700">
            <Cpu className="h-3.5 w-3.5 text-slate-400" />
            {traces[0].modelChain.map((m, i) => (
              <span key={m} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-slate-400">→</span>}
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11.5px]">{m}</span>
              </span>
            ))}
            <span className="text-slate-400">→ rule-based</span>
          </p>
          {fallbacks.map((f, i) => (
            <p key={i} className="mt-1 text-[12px] text-amber-700">
              Fell back from {f.model}: {f.error}
            </p>
          ))}

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">LLM calls</p>
          <table className="mt-1 w-full text-[12px]">
            <thead className="text-left text-slate-400">
              <tr>
                <th className="py-1 font-medium">#</th>
                <th className="py-1 font-medium">Model</th>
                <th className="py-1 text-right font-medium">In</th>
                <th className="py-1 text-right font-medium">Out</th>
                <th className="py-1 text-right font-medium">Latency</th>
                <th className="py-1 text-right font-medium">Finish</th>
              </tr>
            </thead>
            <tbody className="tabular-nums text-slate-700">
              {calls.map((c, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="py-1">{i + 1}</td>
                  <td className="py-1 font-mono text-[11px]">{c.model.split('/')[1] ?? c.model}</td>
                  <td className="py-1 text-right">{c.inputTokens}</td>
                  <td className="py-1 text-right">{c.outputTokens}</td>
                  <td className="py-1 text-right">{c.ms} ms</td>
                  <td className="py-1 text-right text-slate-500">{c.finish}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Tool executions</p>
          <ul className="mt-1.5 space-y-1.5">
            {tools.map((t, i) => (
              <li key={i} className="flex items-center gap-2 text-[12px]">
                <span className="w-40 shrink-0 truncate font-mono text-slate-700">{t.name}</span>
                <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className={cn('absolute inset-y-0 left-0 rounded-full', t.ok ? 'bg-blue-400' : 'bg-amber-400')} style={{ width: `${Math.max(3, (t.ms / maxTool) * 100)}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right tabular-nums text-slate-500">{t.ms} ms</span>
                {t.cached && <Badge tone="sky">cache</Badge>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
