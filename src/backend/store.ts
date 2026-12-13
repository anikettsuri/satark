import { Redis } from '@upstash/redis';

/**
 * Tiny key-value store used for three things:
 *   1. Community scam reports (shared memory across all users and sessions)
 *   2. Each browser's investigation history (memory across sessions)
 *   3. A 6-hour cache of domain lookups (fewer calls to free public APIs)
 *
 * Upstash Redis (free tier) when configured; otherwise an in-memory Map so the
 * app runs locally with zero setup. In-memory data resets on restart and is not
 * shared between serverless instances; that trade-off is noted in the README.
 */

export interface Store {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  /** Push to the front of a list and keep at most `max` items. */
  pushCapped<T>(key: string, value: T, max: number): Promise<void>;
  list<T>(key: string, max: number): Promise<T[]>;
  kind: 'upstash' | 'memory';
}

function memoryStore(): Store {
  const data = new Map<string, { value: unknown; expires?: number }>();
  const read = (key: string) => {
    const hit = data.get(key);
    if (!hit) return null;
    if (hit.expires && hit.expires < Date.now()) {
      data.delete(key);
      return null;
    }
    return hit.value;
  };
  return {
    kind: 'memory',
    async get<T>(key: string) {
      return (read(key) as T) ?? null;
    },
    async set(key, value, ttl) {
      data.set(key, { value, expires: ttl ? Date.now() + ttl * 1000 : undefined });
    },
    async pushCapped(key, value, max) {
      const current = (read(key) as unknown[]) ?? [];
      data.set(key, { value: [value, ...current].slice(0, max) });
    },
    async list<T>(key: string, max: number) {
      return (((read(key) as T[]) ?? []) as T[]).slice(0, max);
    },
  };
}

function upstashStore(url: string, token: string): Store {
  const redis = new Redis({ url, token });
  return {
    kind: 'upstash',
    async get<T>(key: string) {
      return (await redis.get<T>(key)) ?? null;
    },
    async set(key, value, ttl) {
      if (ttl) await redis.set(key, value, { ex: ttl });
      else await redis.set(key, value);
    },
    async pushCapped(key, value, max) {
      await redis.lpush(key, value);
      await redis.ltrim(key, 0, max - 1);
    },
    async list<T>(key: string, max: number) {
      return (await redis.lrange<T>(key, 0, max - 1)) ?? [];
    },
  };
}

const globalForStore = globalThis as unknown as { __satarkStore?: Store };

export function getStore(): Store {
  if (!globalForStore.__satarkStore) {
    const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
    globalForStore.__satarkStore = url && token ? upstashStore(url, token) : memoryStore();
  }
  return globalForStore.__satarkStore;
}
