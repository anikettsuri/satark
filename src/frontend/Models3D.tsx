/**
 * Decorative 3D models built with CSS 3D transforms only (no WebGL, no library).
 * Thickness comes from stacking identical slices along the Z axis inside a
 * `preserve-3d` scene; the scene then rotates, so the edges show as real depth.
 */

const SHIELD = 'M50 4 L90 17 V52 C90 81 72 99 50 111 C28 99 10 81 10 52 V17 Z';

export function Shield3D({ size = 150 }: { size?: number }) {
  const depth = 14;
  const h = size * 1.15;
  return (
    <div className="relative" style={{ width: size, height: h + 34 }} aria-hidden>
      <div className="scene absolute inset-x-0 top-0" style={{ height: h }}>
        <div className="rotor spin-shield">
          {Array.from({ length: depth }).map((_, i) => (
            <svg key={i} viewBox="0 0 100 115" className="absolute inset-0 h-full w-full" style={{ transform: `translateZ(${(i - depth) * 1.3}px)` }}>
              <path d={SHIELD} fill="#2b2687" />
            </svg>
          ))}
          <svg viewBox="0 0 100 115" className="absolute inset-0 h-full w-full" style={{ transform: 'translateZ(1px)' }}>
            <path d={SHIELD} fill="#4f46e5" stroke="#111" strokeWidth="3" strokeLinejoin="round" />
            <path d="M50 12 L83 23 V44 C70 40 34 44 17 52 V23 Z" fill="#fff" fillOpacity="0.22" />
            <path d="M32 58 L45 71 L70 44" fill="none" stroke="#111" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M32 58 L45 71 L70 44" fill="none" stroke="#fff" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <div className="ground-shadow absolute bottom-0 left-1/2 h-4 w-3/4 rounded-[50%] bg-accent blur-[8px]" />
    </div>
  );
}

export function Phone3D({ width = 190 }: { width?: number }) {
  const height = width * 1.95;
  const depth = 12;
  return (
    <div className="relative" style={{ width, height: height + 40 }} aria-hidden>
      <div className="scene absolute inset-x-0 top-0" style={{ height }}>
        <div className="rotor sway-phone">
          {/* body thickness */}
          {Array.from({ length: depth }).map((_, i) => (
            <div key={i} className="absolute inset-0 rounded-[30px] bg-[#34343d]" style={{ transform: `translateZ(${(i - depth) * 1.2}px)` }} />
          ))}
          {/* screen */}
          <div className="absolute inset-0 rounded-[30px] border-[3px] border-[#4a4a55] bg-[#18181c] p-[7px]" style={{ transform: 'translateZ(1px)' }}>
            <div className="paper relative h-full w-full overflow-hidden rounded-[23px] bg-[#fffaf1]">
              <div className="mx-auto mt-2 h-4 w-16 rounded-full bg-[#111]" />
              <div className="mt-3 border-b-2 border-[#111]/10 px-3 pb-2">
                <p className="text-[9px] font-medium uppercase tracking-wider text-[#8a8172]">Message</p>
                <p className="text-[12px] font-bold">+91 98765 43210</p>
              </div>
              <div className="px-2.5 pt-3">
                <div className="rounded-2xl rounded-tl-sm border-2 border-[#111] bg-white p-2.5 text-[10.5px] leading-snug">
                  Dear Customer, your SBI account will be <b>BLOCKED</b> today. Update KYC now:
                  <span className="mt-1 block font-mono text-[9.5px] text-[#4f46e5] underline">sbi-yono-kyc.top/update</span>
                </div>
                <div className="mt-3 space-y-1.5">
                  {['Domain is 3 days old', 'Imitates State Bank of India', 'Matches KYC scam pattern'].map((t) => (
                    <div key={t} className="flex items-center gap-1.5 rounded-lg border-2 border-[#111] bg-[#fde2e2] px-2 py-1 text-[9.5px] font-semibold">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-600" /> {t}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          {/* stamp floats in front of the screen, so it shifts with the 3D sway */}
          <div className="absolute left-1/2 top-[58%] -translate-x-1/2" style={{ transform: 'translateZ(46px) translateX(-50%) rotate(-12deg)' }}>
            <div className="rounded-xl border-[3px] border-[#111] bg-rose-500 px-3 py-1.5 text-center text-white shadow-[4px_4px_0_#111]">
              <p className="text-[19px] font-bold leading-none tracking-wide">SCAM</p>
              <p className="text-[9px] font-semibold opacity-90">risk 95/100</p>
            </div>
          </div>
        </div>
      </div>
      <div className="ground-shadow absolute bottom-0 left-1/2 h-5 w-4/5 rounded-[50%] bg-accent blur-[9px]" />
    </div>
  );
}

/** Small floating sticker that sits flat with a hard shadow. */
export function Sticker({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`paper bob absolute whitespace-nowrap rounded-xl border-2 border-[#111] bg-white px-3 py-1.5 text-[13px] font-semibold shadow-[3px_3px_0_#4f46e5] ${className ?? ''}`} aria-hidden>
      {children}
    </div>
  );
}
