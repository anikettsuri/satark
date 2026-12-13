import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

/**
 * SSRF guard for the URL inspector. The agent follows links that come from
 * attacker-written messages, so a link like http://169.254.169.254/ or
 * http://localhost:6379 must never be fetched from our server.
 *
 * Known limitation (documented in README): DNS is resolved here and again by
 * fetch(), so a DNS-rebinding attacker could race the two lookups. Mitigated by
 * re-checking on every redirect hop, short timeouts, GET-only, no credentials and
 * no response body ever leaving the tool except a sanitised title.
 */

const BLOCKED_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.lan', '.home', '.corp', '.intranet'];

export class UnsafeUrlError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function normaliseUrl(raw: string): URL {
  let candidate = raw.trim().replace(/^hxxp/i, 'http').replace(/\[\.\]/g, '.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `https://${candidate}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new UnsafeUrlError('INVALID_URL', 'Not a valid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError('BLOCKED_SCHEME', `Scheme ${url.protocol} is not allowed`);
  }
  if (url.username || url.password) {
    // user:pass@host is a classic phishing obfuscation trick; we never send credentials.
    url.username = '';
    url.password = '';
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new UnsafeUrlError('BLOCKED_PORT', `Port ${url.port} is not allowed`);
  }
  return url;
}

export function isPublicIp(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return false;
  let addr = ipaddr.parse(ip);
  if (addr.kind() === 'ipv6' && (addr as ipaddr.IPv6).isIPv4MappedAddress()) {
    addr = (addr as ipaddr.IPv6).toIPv4Address();
  }
  return addr.range() === 'unicast';
}

export async function assertPublicHost(hostname: string): Promise<string[]> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UnsafeUrlError('BLOCKED_HOST', 'Internal hostnames are not allowed');
  }
  if (ipaddr.isValid(host)) {
    if (!isPublicIp(host)) throw new UnsafeUrlError('BLOCKED_IP', 'Private or reserved IP addresses are not allowed');
    return [host];
  }
  let records: { address: string }[];
  try {
    records = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeUrlError('DOMAIN_DOES_NOT_RESOLVE', 'The domain does not resolve (it may be taken down or never existed)');
  }
  const addresses = records.map((r) => r.address);
  if (addresses.length === 0) throw new UnsafeUrlError('DOMAIN_DOES_NOT_RESOLVE', 'The domain has no address records');
  const bad = addresses.find((a) => !isPublicIp(a));
  if (bad) throw new UnsafeUrlError('BLOCKED_IP', 'Domain resolves to a private or reserved IP address');
  return addresses;
}
