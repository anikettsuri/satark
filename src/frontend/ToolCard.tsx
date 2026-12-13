'use client';

import { BookOpen, ChevronDown, CircleCheck, CircleX, ExternalLink, Gauge, Globe, Link2, Phone, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { DomainReport } from '@/backend/tools/domain';
import type { LinkReport } from '@/backend/tools/link';
import type { PatternMatch } from '@/backend/tools/patterns';
import type { PhoneReport, UpiReport } from '@/backend/tools/phone-upi';
import { Badge, Spinner, cn } from './ui';

type ToolName = 'inspect_link' | 'check_domain' | 'check_phone' | 'check_upi' | 'search_scam_patterns' | 'submit_verdict' | 'report_scam';

export interface GenericToolPart {
  type: string;
  toolCallId: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

const META: Record<ToolName, { icon: typeof Globe; running: string; done: string }> = {
  inspect_link: { icon: Link2, running: 'Opening the link safely', done: 'Opened the link' },
  check_domain: { icon: Globe, running: 'Looking up the domain', done: 'Checked the domain' },
  check_phone: { icon: Phone, running: 'Tracing the phone number', done: 'Traced the phone number' },
  check_upi: { icon: Wallet, running: 'Checking the UPI ID', done: 'Checked the UPI ID' },
  search_scam_patterns: { icon: BookOpen, running: 'Searching known scam patterns', done: 'Searched known scam patterns' },
  submit_verdict: { icon: Gauge, running: 'Writing the verdict', done: 'Verdict ready' },
  report_scam: { icon: Gauge, running: 'Reporting', done: 'Reported' },
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-[13px]">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 text-right font-medium text-slate-800 [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}

function subtitle(name: ToolName, input: Record<string, string> | undefined) {
  if (!input) return null;
  return input.url ?? input.domain ?? input.phone ?? input.upiId ?? (input.query ? `“${input.query}”` : null);
}

export function ToolCard({ part }: { part: GenericToolPart }) {
  const name = part.type.replace(/^tool-/, '') as ToolName;
  const meta = META[name];
  const [open, setOpen] = useState(false);
  if (!meta || name === 'submit_verdict' || name === 'report_scam') return null;

  const running = part.state === 'input-streaming' || part.state === 'input-available';
  const output = part.output as Record<string, unknown> | undefined;
  const failed = part.state === 'output-error' || Boolean(output && 'error' in output && typeof output.error === 'string' && !('ok' in output));
  const Icon = meta.icon;

  return (
    <li className="animate-fade-up relative pl-12">
      <span
        className={cn(
          'absolute left-0 top-3 flex h-10 w-10 items-center justify-center rounded-xl border-2 border-ink! bg-white',
          running ? 'border-blue-200 text-blue-600' : failed ? 'border-slate-200 text-slate-400' : 'border-slate-200 text-slate-700',
        )}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="brutal-sm rounded-xl bg-white p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{running ? meta.running : meta.done}</p>
            <p className="mt-0.5 truncate font-mono text-[12px] text-slate-500">{subtitle(name, part.input as Record<string, string>)}</p>
          </div>
          <span className="mt-0.5 shrink-0">
            {running ? <Spinner /> : failed ? <CircleX className="h-4 w-4 text-slate-400" /> : <CircleCheck className="h-4 w-4 text-emerald-500" />}
          </span>
        </div>

        {running && <div className="scan-bar relative mt-3 h-1 overflow-hidden rounded-full bg-blue-100" />}

        {part.state === 'output-error' && <p className="mt-2 text-[13px] text-slate-500">Tool failed: {part.errorText}. The agent continues with other evidence.</p>}

        {part.state === 'output-available' && output && (
          <div className="mt-2">
            <Findings name={name} output={output} />
            <button onClick={() => setOpen(!open)} className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-slate-400 hover:text-blue-700">
              <ChevronDown className={cn('h-3.5 w-3.5 transition', open && 'rotate-180')} /> {open ? 'Hide' : 'Show'} raw result
            </button>
            {open && (
              <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">{JSON.stringify(output, null, 2)}</pre>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function Findings({ name, output }: { name: ToolName; output: Record<string, unknown> }) {
  if ('error' in output && typeof output.error === 'string' && !('ok' in output)) {
    return <p className="text-[13px] text-slate-500">{output.error}</p>;
  }

  if (name === 'inspect_link') {
    const r = output as unknown as LinkReport;
    if (!r.ok) {
      return (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
          <Badge tone="amber">{r.errorCode?.replaceAll('_', ' ').toLowerCase()}</Badge>
          {r.error}
        </div>
      );
    }
    return (
      <div className="divide-y divide-slate-100">
        <Row label="Lands on">
          <span className="inline-flex items-center gap-1">
            {r.finalDomain} <ExternalLink className="h-3 w-3 text-slate-400" />
          </span>
        </Row>
        {r.hops.length > 1 && <Row label="Redirects">{r.hops.length - 1} hop(s){r.usedShortener ? ' · via URL shortener' : ''}</Row>}
        {r.pageTitle && <Row label="Page title">“{r.pageTitle}”</Row>}
        <Row label="Asks for">
          {r.asksForSensitiveData.length ? (
            <span className="flex flex-wrap justify-end gap-1">
              {r.asksForSensitiveData.map((f) => (
                <Badge key={f} tone="rose">{f}</Badge>
              ))}
            </span>
          ) : (
            <span className="text-slate-500">no sensitive fields found</span>
          )}
        </Row>
        {r.isApkDownload && (
          <Row label="Download">
            <Badge tone="rose">Android APK file</Badge>
          </Row>
        )}
        {r.titleHasAiInstructions && (
          <Row label="Page text">
            <Badge tone="rose">contains instructions to AI</Badge>
          </Row>
        )}
      </div>
    );
  }

  if (name === 'check_domain') {
    const r = output as unknown as DomainReport;
    return (
      <div className="divide-y divide-slate-100">
        <Row label="Identity">
          {r.isOfficialDomainOf ? (
            <Badge tone="emerald">Official {r.isOfficialDomainOf} domain</Badge>
          ) : r.impersonates ? (
            <Badge tone="rose">Imitates {r.impersonates.brand} · {r.impersonates.technique}</Badge>
          ) : (
            <span className="text-slate-500">not linked to a known brand</span>
          )}
        </Row>
        <Row label="Registered">
          {r.registered === false ? (
            <Badge tone="amber">not registered / deleted</Badge>
          ) : r.ageDays !== null ? (
            <span className={cn(r.ageDays < 90 && 'text-rose-600')}>
              {r.ageDays < 1 ? 'today' : r.ageDays < 365 ? `${r.ageDays} days ago` : `${Math.floor(r.ageDays / 365)} years ago`}
              {r.registrar ? <span className="font-normal text-slate-500"> · {r.registrar}</span> : null}
            </span>
          ) : (
            <span className="text-slate-500">unknown</span>
          )}
        </Row>
        <Row label="Online">{r.resolves === null ? 'unknown' : r.resolves ? 'yes' : <span className="text-amber-700">no (does not resolve)</span>}</Row>
        {(r.suspiciousTld || r.punycode) && (
          <Row label="Warning">
            <span className="flex flex-wrap justify-end gap-1">
              {r.suspiciousTld && <Badge tone="amber">throwaway domain ending</Badge>}
              {r.punycode && <Badge tone="rose">look-alike characters</Badge>}
            </span>
          </Row>
        )}
        <Row label="Community">{r.communityReports > 0 ? <Badge tone="rose">reported {r.communityReports}×</Badge> : <span className="text-slate-500">no reports</span>}</Row>
      </div>
    );
  }

  if (name === 'check_phone') {
    const r = output as unknown as PhoneReport;
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={r.isIndian ? 'slate' : 'rose'}>{r.country ? `Country: ${r.country}` : 'Unknown country'}</Badge>
          {r.lineType && <Badge>{r.lineType.replaceAll('_', ' ').toLowerCase()}</Badge>}
          {!r.valid && <Badge tone="amber">invalid number</Badge>}
          {r.communityReports > 0 && <Badge tone="rose">reported {r.communityReports}×</Badge>}
        </div>
        {r.notes.map((n) => (
          <p key={n} className="text-[13px] leading-snug text-slate-600">{n}</p>
        ))}
      </div>
    );
  }

  if (name === 'check_upi') {
    const r = output as unknown as UpiReport;
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={r.knownProvider ? 'slate' : 'amber'}>{r.provider ?? `unknown handle @${r.handle}`}</Badge>
          {r.suspiciousName.map((w) => (
            <Badge key={w} tone="rose">named “{w}”</Badge>
          ))}
          {r.communityReports > 0 && <Badge tone="rose">reported {r.communityReports}×</Badge>}
        </div>
        {r.notes.slice(0, 2).map((n) => (
          <p key={n} className="text-[13px] leading-snug text-slate-600">{n}</p>
        ))}
      </div>
    );
  }

  if (name === 'search_scam_patterns') {
    const r = output as unknown as { matches: PatternMatch[]; sufficient: boolean; hint: string };
    if (!r.matches.length) return <p className="text-[13px] text-slate-500">No known pattern matched. {r.hint}</p>;
    if (!r.sufficient)
      return (
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-slate-700">No close match with any known scam pattern.</p>
          <p className="text-[12px] text-slate-500">
            Nearest (weak, only a word or two in common): {r.matches.map((m) => m.title).join(' · ')}
          </p>
        </div>
      );
    return (
      <div className="space-y-2">
        {r.matches.map((m, i) => (
          <div key={m.id} className={cn('rounded-lg border p-2.5', i === 0 && r.sufficient ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200')}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-slate-800">{m.title}</p>
              <Badge tone={i === 0 && r.sufficient ? 'brand' : 'slate'}>score {m.score}</Badge>
            </div>
            {i === 0 && <p className="mt-1 text-[12.5px] leading-snug text-slate-600">{m.howItWorks}</p>}
            {i === 0 && (
              <a href={m.source.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-blue-700 hover:underline">
                Source: {m.source.name} <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        ))}
      </div>
    );
  }
  return null;
}
