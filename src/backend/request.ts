import { getStore } from './store';

/** Anonymous browser id (a random UUID kept in localStorage); used only for history. */
export function getUserId(req: Request): string {
  const id = req.headers.get('x-satark-user') ?? '';
  return /^[0-9a-f-]{36}$/i.test(id) ? id.toLowerCase() : 'anonymous';
}

export function getClientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

/**
 * Fixed-window rate limit per IP. Protects the free-tier API key from being
 * drained by one visitor. Not atomic across instances (good enough here; the
 * README lists @upstash/ratelimit as the production upgrade).
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const store = getStore();
  const windowId = Math.floor(Date.now() / 1000 / windowSeconds);
  const k = `rl:${key}:${windowId}`;
  const used = (await store.get<number>(k)) ?? 0;
  if (used >= limit) {
    const resetIn = windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds);
    return { ok: false as const, resetIn };
  }
  await store.set(k, used + 1, windowSeconds);
  return { ok: true as const, remaining: limit - used - 1 };
}
