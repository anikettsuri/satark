'use client';

import { ArrowRight, Lock, ScanLine } from 'lucide-react';
import { useState } from 'react';
import { SAMPLES } from '@/backend/samples';
import type { ReplyLanguage } from '@/backend/agent/prompt';
import { Phone3D, Shield3D, Sticker } from './Models3D';
import { cn } from './ui';

const LANGS: { value: ReplyLanguage; label: string }[] = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'हिन्दी' },
  { value: 'Hinglish', label: 'Hinglish' },
];

const field =
  'w-full rounded-xl border-2 border-ink bg-paper px-4 text-ink outline-none transition focus:bg-white focus:shadow-[3px_3px_0_#4f46e5]';

export function Composer({ onSubmit, disabled }: { onSubmit: (text: string, sender: string, language: ReplyLanguage) => void; disabled?: boolean }) {
  const [text, setText] = useState('');
  const [sender, setSender] = useState('');
  const [language, setLanguage] = useState<ReplyLanguage>('English');
  const tooShort = text.trim().length < 5;

  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 pb-20 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] lg:gap-14">
        {/* Left: what Satark is */}
        <div className="text-center lg:text-left">
          <span className="paper animate-fade-up inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-3 py-1 text-xs font-semibold shadow-[3px_3px_0_#4f46e5]">
            <span className="h-2 w-2 rounded-full bg-accent" /> AI agent · built for India · free to use
          </span>
          <h1 className="animate-fade-up mt-6 text-[2.6rem] font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-[3.4rem] xl:text-[3.9rem]">
            Scam message?
            <br />
            Caught. Checked. <span className="text-accent-light">Done.</span>
          </h1>
          <p className="animate-fade-up mx-auto mt-5 max-w-lg text-[16.5px] leading-relaxed text-white/70 lg:mx-0">
            Paste any SMS, WhatsApp message or email. Satark opens links safely, checks domain age, traces phone numbers and UPI IDs, and
            tells you exactly what to do.
          </p>
          <ul className="mx-auto mt-6 flex max-w-lg flex-wrap justify-center gap-x-6 gap-y-2 text-[13px] font-medium text-white/60 lg:mx-0 lg:justify-start">
            <li>✓ Domain age from official registries</li>
            <li>✓ Look-alike bank sites</li>
            <li>✓ Can&apos;t be tricked by AI-bait text</li>
          </ul>

          {/* 3D models under the description on large screens */}
          <div className="pointer-events-none relative mt-10 hidden h-[320px] lg:block">
            <div className="absolute bottom-6 left-0">
              <Shield3D size={125} />
              <Sticker className="-top-6 left-14">🔗 link checked</Sticker>
            </div>
            {/* rendered at its design size, then scaled, so the screen text stays crisp */}
            <div className="absolute bottom-0 left-[185px] origin-bottom-left scale-[0.78]">
              <Phone3D width={190} />
              <Sticker className="-right-28 top-[40%] [animation-delay:-3s]">⚠️ OTP never</Sticker>
            </div>
          </div>
        </div>

        {/* Right: the message box */}
        <div className="brutal animate-fade-up mx-auto w-full max-w-xl rounded-2xl bg-white p-5 text-left [animation-delay:80ms] sm:p-6 lg:max-w-none">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tooShort && !disabled) onSubmit(text.trim(), sender.trim(), language);
            }}
          >
            <div className="flex items-center justify-between">
              <label htmlFor="msg" className="text-sm font-bold">
                Paste the message you received
              </label>
              <span className={cn('text-xs font-medium tabular-nums', text.length > 4000 ? 'text-rose-600' : 'text-[#8a8172]')}>{text.length}/4000</span>
            </div>
            <textarea
              id="msg"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              maxLength={4000}
              placeholder="e.g. Dear customer, your account will be blocked today. Update KYC at…"
              className={cn(field, 'mt-2 resize-none py-3 text-[15px] leading-relaxed')}
            />

            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
              <input
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                maxLength={80}
                placeholder="Sender (optional): number or sender ID"
                className={cn(field, 'py-2.5 text-sm')}
              />
              <div className="flex rounded-xl border-2 border-ink bg-paper p-1" role="radiogroup" aria-label="Reply language">
                {LANGS.map((l) => (
                  <button
                    type="button"
                    key={l.value}
                    role="radio"
                    aria-checked={language === l.value}
                    onClick={() => setLanguage(l.value)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-[13px] font-semibold transition',
                      language === l.value ? 'bg-ink text-white' : 'text-[#5b5650] hover:text-ink',
                    )}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={tooShort || disabled}
              className="brutal-sm brutal-press group mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3.5 text-[15px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ScanLine className="h-[18px] w-[18px]" />
              Investigate this message
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </button>
          </form>

          <p className="mt-5 text-center text-xs font-medium text-[#8a8172]">Or try an example: one click fills the box</p>
          {(
            [
              ['scam', 'Scam examples', 'bg-rose-500'],
              ['safe', 'Real messages', 'bg-emerald-500'],
            ] as const
          ).map(([kind, title, dot]) => (
            <div key={kind} className="mt-2.5">
              <p className="mb-1.5 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#5b5650]">
                <span className={cn('h-2 w-2 rounded-full border border-ink', dot)} /> {title}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {SAMPLES.filter((s) => s.expected === kind).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setText(s.text);
                      setSender(s.sender ?? '');
                    }}
                    className={cn(
                      'brutal-press rounded-full border-2 border-ink px-3 py-1.5 text-[13px] font-medium',
                      kind === 'scam' ? 'bg-paper hover:bg-[#fde2e2]' : 'bg-paper hover:bg-[#dcfce7]',
                    )}
                  >
                    <span className="mr-1">{s.emoji}</span>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink/25 px-3 py-2.5 text-center text-xs text-[#5b5650]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            Links are opened on our server, never on your phone. Nothing is shared unless you approve it.
          </div>
        </div>

      </div>
    </section>
  );
}
