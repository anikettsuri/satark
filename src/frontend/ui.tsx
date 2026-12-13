'use client';

import type { ReactNode } from 'react';

export type Verdict = 'scam' | 'suspicious' | 'likely_safe';

export const VERDICT_STYLE: Record<Verdict, { label: string; ring: string; text: string; bg: string; border: string; soft: string; dot: string }> = {
  scam: { label: 'Scam', ring: '#e11d48', text: 'text-rose-700', bg: 'bg-rose-600', border: 'border-rose-200', soft: 'bg-rose-50', dot: 'bg-rose-500' },
  suspicious: { label: 'Suspicious', ring: '#d97706', text: 'text-amber-700', bg: 'bg-amber-500', border: 'border-amber-200', soft: 'bg-amber-50', dot: 'bg-amber-500' },
  likely_safe: { label: 'Likely safe', ring: '#059669', text: 'text-emerald-700', bg: 'bg-emerald-600', border: 'border-emerald-200', soft: 'bg-emerald-50', dot: 'bg-emerald-500' },
};

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('brutal rounded-2xl bg-white', className)}>{children}</div>;
}

type Tone = 'slate' | 'brand' | 'rose' | 'amber' | 'emerald' | 'sky';
const TONES: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  brand: 'bg-blue-50 text-blue-700 ring-blue-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200',
};

export function Badge({ children, tone = 'slate', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', TONES[tone], className)}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('h-4 w-4 animate-spin text-blue-600', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Circular risk meter, 0-100. */
export function RiskGauge({ score, verdict, size = 132 }: { score: number; verdict: Verdict; size?: number }) {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = VERDICT_STYLE[verdict].ring;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#f3e6d0" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold tabular-nums tracking-tight" style={{ color }}>
          {score}
        </span>
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">risk score</span>
      </div>
    </div>
  );
}

export function SectionTitle({ icon, children, right }: { icon?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60">
        {icon}
        {children}
      </h3>
      {right}
    </div>
  );
}

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
