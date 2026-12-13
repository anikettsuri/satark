import {
  Ban,
  CreditCard,
  EyeOff,
  Fingerprint,
  FishingHook,
  IndianRupee,
  KeyRound,
  Link2Off,
  Lock,
  Mail,
  MessageSquareWarning,
  PhoneOff,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Smartphone,
  TriangleAlert,
  UserX,
  VenetianMask,
  type LucideIcon,
} from 'lucide-react';

/**
 * Faint fraud and privacy doodles behind the whole page: phishing hooks, masks,
 * locks, fingerprints and the words scammers ask for. Positions come from a
 * fixed seed, so server and browser render the same layout (no hydration mismatch).
 */
const ICONS: LucideIcon[] = [
  FishingHook, Lock, VenetianMask, Fingerprint, ShieldAlert, KeyRound, EyeOff, MessageSquareWarning, IndianRupee, Link2Off,
  Smartphone, ScanFace, TriangleAlert, CreditCard, UserX, PhoneOff, ShieldCheck, Siren, Mail, Ban,
];
const WORDS = ['OTP', 'KYC', 'UPI PIN', '****', 'CVV', 'https://', '+91', '₹₹₹', 'PASSWORD', 'APK'];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const COLS = 11;
const ROWS = 8;
const ITEMS = (() => {
  const rand = seeded(42);
  const out: { x: number; y: number; r: number; size: number; icon?: LucideIcon; word?: string }[] = [];
  let i = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = ((col + 0.15 + rand() * 0.7) / COLS) * 100;
      const y = ((row + 0.15 + rand() * 0.7) / ROWS) * 100;
      const r = Math.round(rand() * 50 - 25);
      const size = Math.round(24 + rand() * 14);
      if ((row + col) % 3 === 2) out.push({ x, y, r, size, word: WORDS[i % WORDS.length] });
      else out.push({ x, y, r, size, icon: ICONS[i % ICONS.length] });
      i++;
    }
  }
  return out;
})();

export function BgPattern() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden text-white/[0.08] sm:text-white/[0.12] [mask-image:linear-gradient(to_right,black_0%,black_20%,rgba(0,0,0,0.3)_34%,rgba(0,0,0,0.3)_66%,black_80%,black_100%)]" aria-hidden>
      {ITEMS.map((it, i) => (
        <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${it.x}%`, top: `${it.y}%`, transform: `rotate(${it.r}deg)` }}>
          {it.icon ? (
            <it.icon style={{ width: it.size, height: it.size }} strokeWidth={2} />
          ) : (
            <span className="font-mono font-bold tracking-wider" style={{ fontSize: it.size * 0.6 }}>
              {it.word}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
