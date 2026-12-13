import { parse } from 'tldts';
import { BRANDS, SUSPICIOUS_TLDS } from '../knowledge/brands';
import { getStore } from '../store';
import { getReportCount } from './community';

/**
 * check_domain: who owns this domain, how old is it, and is it pretending to be
 * a brand? Uses only free, key-less public services:
 *   - RDAP (rdap.org): the official successor of WHOIS, gives the registration date
 *   - Cloudflare DNS-over-HTTPS: does the domain resolve at all?
 * plus our own brand look-alike detection and community reports.
 */

export interface DomainReport {
  domain: string;
  registrableDomain: string;
  isOfficialDomainOf: string | null;
  impersonates: { brand: string; technique: 'brand keyword in domain' | 'typosquat (misspelling)' | 'brand in subdomain' } | null;
  suspiciousTld: boolean;
  punycode: boolean;
  registered: boolean | null;
  createdAt: string | null;
  ageDays: number | null;
  registrar: string | null;
  resolves: boolean | null;
  communityReports: number;
  lookupErrors: string[];
  cached?: boolean;
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/**
 * Short keywords (sbi, rbi, dhl) must start a token, otherwise "turbine" would
 * match "rbi". Longer keywords may appear anywhere once hyphens are removed, so
 * "india-post-delivery" still matches "indiapost".
 */
function containsBrand(text: string, keywords: string[]): boolean {
  const tokens = text.split(/[^a-z]+/).filter(Boolean);
  const joined = tokens.join('');
  return keywords.some((k) => {
    const kw = k.replace(/[^a-z]/g, '');
    return kw.length <= 3 ? tokens.some((t) => t.startsWith(kw)) : joined.includes(kw);
  });
}

/** Pure function (no network): brand / look-alike analysis. Unit-tested. */
export function analyseBrand(hostname: string) {
  const parsed = parse(hostname.toLowerCase());
  const registrable = parsed.domain ?? hostname.toLowerCase();
  const host = parsed.hostname ?? hostname.toLowerCase();
  const tld = parsed.publicSuffix ?? '';
  const label = parsed.domainWithoutSuffix ?? registrable;

  const official = BRANDS.find((b) => b.official.some((o) => host === o || host.endsWith(`.${o}`)));
  let impersonates: DomainReport['impersonates'] = null;

  if (!official) {
    const subdomain = parsed.subdomain ?? '';
    for (const brand of BRANDS) {
      if (containsBrand(label, brand.keywords)) {
        impersonates = { brand: brand.name, technique: 'brand keyword in domain' };
        break;
      }
      const officialLabels = brand.official.map((o) => parse(o).domainWithoutSuffix ?? o);
      const isTypo = officialLabels.some((o) => {
        if (o.length < 5 || label === o) return false;
        return levenshtein(label, o) <= (o.length >= 7 ? 2 : 1);
      });
      if (isTypo) {
        impersonates = { brand: brand.name, technique: 'typosquat (misspelling)' };
        break;
      }
      if (subdomain && subdomain !== 'www' && containsBrand(subdomain, brand.keywords)) {
        impersonates = { brand: brand.name, technique: 'brand in subdomain' };
        break;
      }
    }
  }

  return {
    registrableDomain: registrable,
    isOfficialDomainOf: official?.name ?? null,
    impersonates,
    suspiciousTld: SUSPICIOUS_TLDS.has(tld.split('.').pop() ?? ''),
    punycode: host.split('.').some((p) => p.startsWith('xn--')),
  };
}

const UA = 'SatarkBot/1.0 (scam-checker; +https://github.com)';
let bootstrap: { loadedAt: number; servers: Map<string, string> } | null = null;

/**
 * IANA publishes which registry runs the RDAP server for every TLD. We query the
 * registry directly (e.g. NIXI for .in, Verisign for .com) instead of a
 * third-party proxy; the list is cached in memory for 24 h.
 */
async function rdapServerFor(domain: string): Promise<string> {
  if (!bootstrap || Date.now() - bootstrap.loadedAt > 86_400_000) {
    const res = await fetch('https://data.iana.org/rdap/dns.json', { signal: AbortSignal.timeout(6000), headers: { 'user-agent': UA } });
    const data = (await res.json()) as { services: [string[], string[]][] };
    const servers = new Map<string, string>();
    for (const [tlds, urls] of data.services) for (const tld of tlds) servers.set(tld, urls[0]);
    bootstrap = { loadedAt: Date.now(), servers };
  }
  const tld = domain.split('.').pop() ?? '';
  const base = bootstrap.servers.get(tld);
  return base ? `${base.replace(/\/$/, '')}/domain/` : 'https://rdap.org/domain/';
}

async function rdapLookup(domain: string) {
  const base = await rdapServerFor(domain);
  const res = await fetch(`${base}${encodeURIComponent(domain)}`, {
    headers: { accept: 'application/rdap+json', 'user-agent': UA },
    signal: AbortSignal.timeout(6000),
  });
  if (res.status === 404) return { registered: false, createdAt: null, registrar: null };
  if (!res.ok) throw new Error(`RDAP returned ${res.status}`);
  const data = (await res.json()) as {
    events?: { eventAction: string; eventDate: string }[];
    entities?: { roles?: string[]; vcardArray?: [string, [string, object, string, string][]] }[];
  };
  const created = data.events?.find((e) => e.eventAction === 'registration')?.eventDate ?? null;
  const registrarEntity = data.entities?.find((e) => e.roles?.includes('registrar'));
  const registrar = registrarEntity?.vcardArray?.[1]?.find((f) => f[0] === 'fn')?.[3] ?? null;
  return { registered: true, createdAt: created, registrar };
}

async function dnsResolves(domain: string): Promise<boolean> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`, {
    headers: { accept: 'application/dns-json' },
    signal: AbortSignal.timeout(4000),
  });
  const data = (await res.json()) as { Status: number; Answer?: unknown[] };
  return data.Status === 0 && (data.Answer?.length ?? 0) > 0;
}

export async function checkDomain(input: string): Promise<DomainReport> {
  const hostname = input.replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].replace(/^www\./, '').toLowerCase();
  const brand = analyseBrand(hostname);
  const domain = brand.registrableDomain;

  const cacheKey = `cache:domain:${domain}`;
  const store = getStore();
  const cached = await store.get<DomainReport>(cacheKey);
  if (cached) {
    return { ...cached, communityReports: await getReportCount('domain', domain), cached: true };
  }

  const lookupErrors: string[] = [];
  // Both lookups run in parallel; a failure in one never fails the whole tool.
  const [rdap, resolves] = await Promise.all([
    rdapLookup(domain).catch((e: Error) => {
      lookupErrors.push(`registration lookup failed: ${e.message}`);
      return { registered: null, createdAt: null, registrar: null };
    }),
    dnsResolves(domain).catch(() => {
      lookupErrors.push('DNS lookup failed');
      return null;
    }),
  ]);

  const ageDays = rdap.createdAt ? Math.floor((Date.now() - new Date(rdap.createdAt).getTime()) / 86_400_000) : null;

  const report: DomainReport = {
    domain: hostname,
    ...brand,
    registered: rdap.registered,
    createdAt: rdap.createdAt,
    ageDays,
    registrar: rdap.registrar,
    resolves,
    communityReports: await getReportCount('domain', domain),
    lookupErrors,
  };
  if (lookupErrors.length === 0) await store.set(cacheKey, report, 6 * 3600);
  return report;
}
