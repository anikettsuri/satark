/**
 * Satark logo. "Satark" (सतर्क) means "alert, watchful" in Hindi, so the mark
 * is a shield with a watchful eye and an alert dot, drawn in the app's
 * neo-brutalist style: thick black outline and a hard offset shadow.
 * The same drawing is used for the browser tab icon (src/app/icon.svg).
 */
const SHIELD = 'M24 3 L41 9 V23 C41 34 33.5 41.5 24 45 C14.5 41.5 7 34 7 23 V9 Z';

export function LogoMark({ size = 40, animated = true }: { size?: number; animated?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0 overflow-visible">
      {/* hard shadow */}
      <path d={SHIELD} transform="translate(3 3)" fill="#fff" />
      {/* shield */}
      <path d={SHIELD} fill="#4f46e5" stroke="#111" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M24 7 L37.5 11.8 V20 C30 18.5 18 19.5 10.5 23.5 V11.8 Z" fill="#fff" fillOpacity="0.16" />
      {/* watchful eye */}
      <g className={animated ? 'logo-blink' : undefined}>
        <path d="M11.5 25 C16 18 32 18 36.5 25 C32 32 16 32 11.5 25 Z" fill="#fff" stroke="#111" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="24" cy="25" r="4.8" fill="#111" />
        <circle cx="25.7" cy="23.3" r="1.5" fill="#fff" />
      </g>
      {/* alert dot */}
      <g className={animated ? 'logo-alert' : undefined}>
        <circle cx="40" cy="8" r="5.2" fill="#fbbf24" stroke="#111" strokeWidth="2" />
        <path d="M40 5.4 V8.7" stroke="#111" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="40" cy="10.7" r="0.95" fill="#111" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="group flex items-center gap-3">
      <span className="transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-105">
        <LogoMark size={40} />
      </span>
      <span className="text-left leading-tight">
        <span className="flex items-baseline gap-1.5">
          <span className="text-[19px] font-bold tracking-tight">Satark</span>
          <span className="text-[13px] font-semibold text-accent-light">सतर्क</span>
        </span>
        <span className="block text-[11px] text-white/55">AI scam investigator</span>
      </span>
    </span>
  );
}
