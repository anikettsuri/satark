'use client';

import { Check, Globe, Phone, Users, Wallet, X } from 'lucide-react';
import type { GenericToolPart } from './ToolCard';
import { Badge, Spinner } from './ui';

interface ReportInput {
  category: string;
  indicators: { type: 'domain' | 'phone' | 'upi'; value: string }[];
  reason: string;
}
interface ReportOutput {
  reported: { type: string; value: string; totalReports: number }[];
  alreadyReportedByYou: string[];
  rejectedNotFoundInInvestigation: string[];
}

const ICON = { domain: Globe, phone: Phone, upi: Wallet };

/**
 * Human-in-the-loop UI for report_scam. The agent proposes; the user decides.
 * Nothing is written to the shared blocklist until "Warn others" is clicked.
 */
export function ApprovalCard({
  part,
  onRespond,
  busy,
}: {
  part: GenericToolPart & { approval?: { id: string; approved?: boolean; isAutomatic?: boolean } };
  onRespond: (approvalId: string, approved: boolean) => void;
  busy: boolean;
}) {
  const input = part.input as ReportInput | undefined;
  if (!input) return null;

  const header = (
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-accent text-white">
        <Users className="h-5 w-5" />
      </span>
      <div>
        <p className="text-sm font-semibold text-slate-900">Warn other Satark users?</p>
        <p className="mt-0.5 text-[13px] text-slate-600">{input.reason}</p>
      </div>
    </div>
  );

  const list = (
    <ul className="mt-3 space-y-1.5">
      {input.indicators.map((ind) => {
        const Icon = ICON[ind.type];
        return (
          <li key={`${ind.type}:${ind.value}`} className="flex items-center gap-2 rounded-lg border-2 border-ink bg-white px-3 py-2 text-[13px]">
            <Icon className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-mono text-slate-800 [overflow-wrap:anywhere]">{ind.value}</span>
            <Badge className="ml-auto">{ind.type}</Badge>
          </li>
        );
      })}
    </ul>
  );

  if (part.state === 'approval-requested' && part.approval && !part.approval.isAutomatic) {
    return (
      <li className="animate-fade-up relative pl-12">
        <div className="brutal rounded-xl bg-[#e9e7ff] p-4">
          {header}
          {list}
          <p className="mt-3 text-[12px] text-slate-500">
            Approving adds these to the shared community blocklist, so the next person who gets this message sees it was reported. Nothing
            else is shared. Your approval is required because this affects other users.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              disabled={busy}
              onClick={() => onRespond(part.approval!.id, true)}
              className="brutal-sm brutal-press flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> Warn others
            </button>
            <button
              disabled={busy}
              onClick={() => onRespond(part.approval!.id, false)}
              className="brutal-sm brutal-press flex items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              <X className="h-4 w-4" /> Not now
            </button>
          </div>
        </div>
      </li>
    );
  }

  if (part.state === 'approval-responded' || part.state === 'input-available') {
    return (
      <li className="relative pl-12">
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white p-3.5 text-sm text-slate-700">
          <Spinner /> Adding to the community blocklist…
        </div>
      </li>
    );
  }

  if (part.state === 'output-denied') {
    return (
      <li className="relative pl-12">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-600">You chose not to share these indicators. Nothing was reported.</div>
      </li>
    );
  }

  if (part.state === 'output-available') {
    const out = part.output as ReportOutput;
    return (
      <li className="animate-fade-up relative pl-12">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <Check className="h-4 w-4" /> Thank you, other users will now be warned
          </p>
          <ul className="mt-2 space-y-1 text-[13px] text-slate-700">
            {out.reported.map((r) => (
              <li key={r.value}>
                <span className="font-mono">{r.value}</span>: now reported {r.totalReports}×
              </li>
            ))}
            {out.alreadyReportedByYou.map((v) => (
              <li key={v} className="text-slate-500">
                <span className="font-mono">{v}</span>: you had already reported this
              </li>
            ))}
            {out.rejectedNotFoundInInvestigation.map((v) => (
              <li key={v} className="text-slate-500">
                <span className="font-mono">{v}</span>: skipped by a safety check (not found in this investigation)
              </li>
            ))}
          </ul>
        </div>
      </li>
    );
  }
  return null;
}
