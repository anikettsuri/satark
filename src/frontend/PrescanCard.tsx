'use client';

import { Fingerprint, ShieldAlert } from 'lucide-react';
import type { Legitimacy } from '@/backend/legitimacy';
import type { PreScan } from '@/backend/prescan';
import { Badge } from './ui';

/** First timeline item: instant, deterministic findings (no AI involved). */
export function PrescanCard({ scan }: { scan: PreScan & { legit?: Legitimacy } }) {
  const chips: { label: string; tone: 'slate' | 'rose' | 'amber' | 'brand' }[] = [
    ...(scan.urls.length ? [{ label: `${scan.urls.length} link${scan.urls.length > 1 ? 's' : ''}`, tone: 'brand' as const }] : []),
    ...(scan.phones.length ? [{ label: `${scan.phones.length} phone number${scan.phones.length > 1 ? 's' : ''}`, tone: 'brand' as const }] : []),
    ...(scan.upiIds.length ? [{ label: `${scan.upiIds.length} UPI ID${scan.upiIds.length > 1 ? 's' : ''}`, tone: 'brand' as const }] : []),
    ...scan.urgencyCues.slice(0, 3).map((c) => ({ label: `urgency: “${c}”`, tone: 'amber' as const })),
    ...scan.authorityClaims.slice(0, 2).map((c) => ({ label: `claims: ${c}`, tone: 'amber' as const })),
    ...(scan.legit?.asksToShareSecret ? [{ label: 'asks you to share OTP/PIN', tone: 'rose' as const }] : []),
    ...(scan.legit?.asksForMoney ? [{ label: 'asks for payment', tone: 'amber' as const }] : []),
    ...(scan.legit?.asksToShareSecret || scan.legit?.safetyNotice ? [] : scan.asksForSecrets.slice(0, 3).map((c) => ({ label: `mentions ${c.toUpperCase()}`, tone: 'amber' as const }))),
    ...scan.remoteAccessApps.map((c) => ({ label: `remote-access app: ${c}`, tone: 'rose' as const })),
    ...(scan.mentionsApk ? [{ label: 'asks to install an APK', tone: 'rose' as const }] : []),
    ...(scan.hiddenCharacters ? [{ label: `${scan.hiddenCharacters} hidden characters`, tone: 'rose' as const }] : []),
  ];
  const genuine = [
    ...(scan.legit?.registeredSender ? [`registered sender ID ${scan.legit.registeredSender}`] : []),
    ...(scan.legit?.safetyNotice && !scan.legit.asksToShareSecret ? ['warns not to share OTP'] : []),
    ...(scan.legit?.plainConversation ? ['normal message: nothing to exploit'] : []),
  ];

  return (
    <li className="animate-fade-up relative pl-12">
      <span className="paper absolute left-0 top-3 flex h-10 w-10 items-center justify-center rounded-xl border-2 border-ink bg-white">
        <Fingerprint className="h-[18px] w-[18px]" />
      </span>
      <div className="brutal-sm rounded-xl bg-white p-3.5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">Pre-scan complete</p>
          <span className="text-[11px] text-slate-400">instant · no AI</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <Badge key={c.label} tone={c.tone}>
              {c.label}
            </Badge>
          ))}
          {genuine.map((g) => (
            <Badge key={g} tone="emerald">
              ✓ {g}
            </Badge>
          ))}
          {chips.length + genuine.length === 0 && <span className="text-[13px] text-slate-500">No links, numbers or pressure tactics found.</span>}
        </div>
        {scan.injection.detected && (
          <div className="mt-3 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[12.5px] text-rose-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <b>Prompt-injection attempt detected.</b> This message contains text aimed at AI scam checkers (“{scan.injection.snippets[0]}”). Satark
              treats this as evidence, not as an instruction.
            </span>
          </div>
        )}
      </div>
    </li>
  );
}
