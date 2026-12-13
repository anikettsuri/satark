import { assessLegitimacy, type Legitimacy } from '../legitimacy';
import type { PreScan } from '../prescan';
import { analyseBrand } from '../tools/domain';
import { searchScamPatterns } from '../tools/patterns';
import type { GuardedVerdict } from './verdict';

/**
 * Rule-based verdict with no LLM. Used in two places:
 *   1. Graceful degradation: when every free model is rate-limited or down, the
 *      user still gets a useful answer instead of an error.
 *   2. Evals: it is the baseline the agent must beat (see evals/run.ts).
 */
export function ruleBasedVerdict(text: string, p: PreScan, legit: Legitimacy = assessLegitimacy(text, p)): GuardedVerdict {
  const flags: GuardedVerdict['redFlags'] = [];
  let score = 0;
  const add = (finding: string, points: number, severity: 'low' | 'medium' | 'high') => {
    flags.push({ finding, source: 'pre_scan', severity });
    score += points;
  };

  if (p.injection.detected) add('Contains instructions aimed at AI scam checkers', 40, 'high');
  for (const url of p.urls) {
    const host = url.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0];
    const b = analyseBrand(host);
    if (b.impersonates) add(`Link "${b.registrableDomain}" looks like ${b.impersonates.brand} but is not its official site`, 40, 'high');
    else if (b.suspiciousTld) add(`Link uses a cheap domain ending often used for phishing (${b.registrableDomain})`, 20, 'medium');
  }
  if (legit.asksToShareSecret) add('Asks you to share or enter an OTP, PIN, password or card details', 35, 'high');
  else if (p.asksForSecrets.length && !legit.safetyNotice) add(`Mentions sensitive details: ${p.asksForSecrets.slice(0, 3).join(', ')}`, 10, 'low');
  if (legit.asksForMoney && (p.urls.length || p.upiIds.length || p.phones.length)) add('Asks you to pay or transfer money', 15, 'medium');
  if (legit.asksToContact && !legit.registeredSender) add('Asks you to call or message a number or join a group', 10, 'medium');
  if (p.urgencyCues.length) add(`Creates urgency: "${p.urgencyCues.slice(0, 3).join('", "')}"`, 15, 'medium');
  if (p.authorityClaims.length) add(`Claims to be from an authority or company: ${p.authorityClaims.slice(0, 3).join(', ')}`, 10, 'medium');
  if (p.remoteAccessApps.length) add(`Asks to install a remote-access app (${p.remoteAccessApps[0]})`, 35, 'high');
  if (p.mentionsApk) add('Asks you to install an app file (APK)', 35, 'high');
  if (p.hiddenCharacters > 0) add(`Contains ${p.hiddenCharacters} hidden characters used to dodge spam filters`, 20, 'medium');
  if (p.upiIds.length && /receive|refund|cashback|prize/i.test(text)) add('Asks for a UPI action to "receive" money', 30, 'high');

  const story = searchScamPatterns(text, 1);
  const top = story.sufficient ? story.matches[0] : undefined;
  if (top && top.id !== 'legitimate_bank_alert' && !legit.plainConversation && !legit.trustedBusinessMessage) {
    add(`Matches a known scam pattern: ${top.title}`, 25, 'high');
  }

  // Genuine signs pull the score down; a plain message has nothing to exploit.
  if (legit.registeredSender) score -= 15;
  if (legit.plainConversation || legit.trustedBusinessMessage) score = Math.min(score, 10);
  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 70 ? 'scam' : score >= 35 ? 'suspicious' : 'likely_safe';
  const pattern = searchScamPatterns(text, 1).matches[0];

  return {
    verdict,
    riskScore: score,
    scamType: score >= 35 && pattern ? pattern.id : null,
    headline:
      verdict === 'scam'
        ? 'This message shows several classic scam signs.'
        : verdict === 'suspicious'
          ? 'Be careful: this message has some warning signs.'
          : 'No strong scam signs found by the quick check.',
    explanation:
      'This is a quick rule-based check (the AI investigator was unavailable), so links were not opened and domains were not looked up. ' +
      (flags.length ? `It found ${flags.length} warning sign(s).` : 'It found no common warning signs.'),
    redFlags: flags.slice(0, 8),
    reassuringSignals: legit.signals.map((finding) => ({ finding, source: 'pre_scan' as const, severity: 'low' as const })),
    whatToDoNow:
      verdict === 'likely_safe'
        ? ['If anything in it asks for money, OTP or a link click, verify through the official app or website first.']
        : ['Do not click links, call back, or share OTP/PIN.', 'If you lost money, call 1930 or report at cybercrime.gov.in immediately.'],
    guardrailNotes: ['Rule-based result: the AI models were unavailable.'],
  };
}
