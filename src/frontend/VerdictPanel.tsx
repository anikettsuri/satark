'use client';

import { Check, Copy, ExternalLink, Info, PhoneCall, Share2, ShieldAlert, ShieldCheck, Siren, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { GuardedVerdict } from '@/backend/agent/verdict';
import type { PreScan } from '@/backend/prescan';
import { Badge, Card, RiskGauge, VERDICT_STYLE, cn } from './ui';

const SOURCE_LABEL: Record<string, string> = {
  pre_scan: 'pre-scan',
  inspect_link: 'link check',
  check_domain: 'domain check',
  check_phone: 'phone check',
  check_upi: 'UPI check',
  search_scam_patterns: 'scam patterns',
};

const SEVERITY_DOT = { high: 'bg-rose-500', medium: 'bg-amber-500', low: 'bg-slate-400' } as const;

export function VerdictSkeleton({ step }: { step: string }) {
  return (
    <Card className="overflow-hidden">
      <div className="scan-bar relative h-1 overflow-hidden bg-blue-100" />
      <div className="p-6">
        <div className="flex items-center gap-5">
          <div className="skeleton h-[132px] w-[132px] rounded-full" />
          <div className="flex-1 space-y-3">
            <div className="skeleton h-5 w-24 rounded-full" />
            <div className="skeleton h-4 w-full rounded" />
            <div className="skeleton h-4 w-2/3 rounded" />
          </div>
        </div>
        <p className="mt-5 text-center text-sm text-slate-500">{step}</p>
      </div>
    </Card>
  );
}

export function VerdictPanel({ verdict, message, preScan, isFallback, fallbackReason }: { verdict: GuardedVerdict; message: string; preScan?: PreScan; isFallback?: boolean; fallbackReason?: string }) {
  const style = VERDICT_STYLE[verdict.verdict];
  const Icon = verdict.verdict === 'likely_safe' ? ShieldCheck : verdict.verdict === 'scam' ? ShieldAlert : TriangleAlert;

  return (
    <div className="space-y-4">
      <Card className={cn('animate-fade-up overflow-hidden border-2', style.border)}>
        <div className={cn('flex items-center gap-2 border-b-2 border-ink px-5 py-2.5 text-sm font-bold text-white', style.bg)}>
          <Icon className="h-4 w-4" /> {style.label}
          {verdict.scamType && <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium">{verdict.scamType.replaceAll('_', ' ')}</span>}
        </div>
        <div className="p-5">
          {isFallback && (
            <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <b>Quick rule-based check.</b> {fallbackReason}
              </span>
            </div>
          )}
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <RiskGauge score={verdict.riskScore} verdict={verdict.verdict} />
            <div>
              <h2 className="text-xl font-semibold leading-snug tracking-tight text-slate-900">{verdict.headline}</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-slate-600">{verdict.explanation}</p>
            </div>
          </div>

          {verdict.redFlags.length > 0 && (
            <div className="mt-6">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Red flags ({verdict.redFlags.length})</p>
              <ul className="mt-2 space-y-2">
                {verdict.redFlags.map((f, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-[14px] text-slate-800">
                    <span className={cn('mt-[7px] h-2 w-2 shrink-0 rounded-full', SEVERITY_DOT[f.severity])} />
                    <span className="flex-1">{f.finding}</span>
                    <Badge className="shrink-0">{SOURCE_LABEL[f.source] ?? f.source}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {verdict.reassuringSignals.length > 0 && (
            <div className="mt-5">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Reassuring signs</p>
              <ul className="mt-2 space-y-2">
                {verdict.reassuringSignals.map((f, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-[14px] text-slate-800">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="flex-1">{f.finding}</span>
                    <Badge className="shrink-0">{SOURCE_LABEL[f.source] ?? f.source}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={cn('mt-6 rounded-xl border-2 border-ink p-4', style.soft)}>
            <p className={cn('text-[12px] font-semibold uppercase tracking-[0.08em]', style.text)}>What to do now</p>
            <ol className="mt-2 space-y-1.5">
              {verdict.whatToDoNow.map((a, i) => (
                <li key={i} className="flex gap-2.5 text-[14px] text-slate-800">
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white', style.bg)}>{i + 1}</span>
                  {a}
                </li>
              ))}
            </ol>
          </div>

          {verdict.guardrailNotes.length > 0 && !isFallback && (
            <div className="mt-4 flex gap-2 rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-[12.5px] text-blue-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <b>Safety checks applied</b>
                <ul className="mt-0.5 list-disc pl-4">
                  {verdict.guardrailNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </Card>

      {verdict.verdict !== 'likely_safe' && <HelpCard verdict={verdict} message={message} preScan={preScan} />}
    </div>
  );
}

function HelpCard({ verdict, message, preScan }: { verdict: GuardedVerdict; message: string; preScan?: PreScan }) {
  const [copied, setCopied] = useState(false);
  const complaint = [
    'Complaint: suspected cyber fraud message',
    `Type: ${verdict.scamType?.replaceAll('_', ' ') ?? 'suspected scam'} (risk ${verdict.riskScore}/100)`,
    preScan?.urls.length ? `Links: ${preScan.urls.join(', ')}` : '',
    preScan?.phones.length ? `Phone numbers: ${preScan.phones.join(', ')}` : '',
    preScan?.upiIds.length ? `UPI IDs: ${preScan.upiIds.join(', ')}` : '',
    `Evidence: ${verdict.redFlags.map((f) => f.finding).join('; ')}`,
    '',
    'Original message:',
    message,
  ]
    .filter((l) => l !== '')
    .join('\n');
  const warning = `⚠️ Scam alert: I received this message and Satark flagged it as a ${verdict.verdict === 'scam' ? 'SCAM' : 'suspicious message'}. ${verdict.headline} Don't click links or share OTPs.\n\n"${message.slice(0, 280)}${message.length > 280 ? '…' : ''}"`;

  return (
    <Card className="animate-fade-up p-5">
      <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-slate-500">
        <Siren className="h-4 w-4 text-rose-500" /> Report &amp; get help
      </p>
      <p className="mt-2 text-[13.5px] text-slate-600">
        Lost money or shared an OTP? Call <b>1930</b> right away. Fast reporting lets banks freeze the money.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <a href="tel:1930" className="flex items-center justify-center gap-2 brutal-sm brutal-press rounded-xl bg-rose-600 px-3 py-2.5 text-sm font-bold text-white">
          <PhoneCall className="h-4 w-4" /> Call 1930 helpline
        </a>
        <a
          href="https://cybercrime.gov.in"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-paper px-3 py-2.5 text-sm font-semibold transition hover:bg-white"
        >
          cybercrime.gov.in <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <a
          href="https://sancharsaathi.gov.in"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-paper px-3 py-2.5 text-sm font-semibold transition hover:bg-white"
        >
          Report number (Chakshu) <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(warning)}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border-2 border-ink bg-paper px-3 py-2.5 text-sm font-semibold transition hover:bg-white"
        >
          <Share2 className="h-3.5 w-3.5" /> Warn family on WhatsApp
        </a>
      </div>
      <button
        onClick={async () => {
          await navigator.clipboard.writeText(complaint);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink/40 px-3 py-2.5 text-sm font-semibold transition hover:bg-[#e9e7ff]"
      >
        {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        {copied ? 'Complaint text copied' : 'Copy ready-to-file complaint text'}
      </button>
    </Card>
  );
}
