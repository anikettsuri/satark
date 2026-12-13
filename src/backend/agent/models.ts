import { google } from '@ai-sdk/google';
import { groq } from '@ai-sdk/groq';
import type { LanguageModelV4, LanguageModelV4CallOptions } from '@ai-sdk/provider';
import { createMockModel } from './mock-model';

/**
 * Model routing, built only on FREE tiers:
 *   1. Google Gemini (free key from aistudio.google.com)  -> primary
 *   2. Groq (free key from console.groq.com)              -> automatic backup
 *   3. Rule-based verdict (agent/fallback.ts)              -> if both are unavailable
 *
 * Free tiers are limited by requests per day, and a 429 is the most likely
 * failure during a live demo. `withFallback` wraps the models so that each agent
 * step tries the primary first and silently moves to the backup on an error,
 * without restarting the investigation.
 */

export interface ModelSlot {
  label: string;
  model: LanguageModelV4;
}

export function availableModels(): ModelSlot[] {
  const slots: ModelSlot[] = [];
  const hasRealKey = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GROQ_API_KEY);
  // Local development / tests only: a scripted model, so the full app can be
  // exercised without any API key. A real key always wins; refused in production.
  const forceMock = process.env.SATARK_MOCK_MODEL === 'force';
  if ((forceMock || (process.env.SATARK_MOCK_MODEL === '1' && !hasRealKey)) && process.env.NODE_ENV !== 'production') {
    slots.push({ label: 'mock/scripted-agent', model: createMockModel() });
    return slots;
  }
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    const id = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    slots.push({ label: `google/${id}`, model: google(id) as LanguageModelV4 });
  }
  if (process.env.GROQ_API_KEY) {
    const id = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
    slots.push({ label: `groq/${id}`, model: groq(id) as LanguageModelV4 });
  }
  return slots;
}

export interface FallbackModel extends LanguageModelV4 {
  /** Which underlying model served the most recent call (for the trace panel). */
  lastServedBy: string;
  failures: { model: string; error: string }[];
}

export function withFallback(slots: ModelSlot[]): FallbackModel {
  if (slots.length === 0) throw new Error('NO_MODEL_CONFIGURED');
  let start = 0; // once a model fails, later steps start from the next one
  const wrapper: FallbackModel = {
    specificationVersion: 'v4',
    provider: 'satark-fallback',
    modelId: slots.map((s) => s.label).join(' -> '),
    supportedUrls: {},
    lastServedBy: slots[0].label,
    failures: [],
    async doGenerate(options: LanguageModelV4CallOptions) {
      return attempt((m) => m.doGenerate(options));
    },
    async doStream(options: LanguageModelV4CallOptions) {
      return attempt((m) => m.doStream(options));
    },
  };

  async function attempt<T>(call: (m: LanguageModelV4) => PromiseLike<T>): Promise<T> {
    let lastError: unknown;
    for (let i = start; i < slots.length; i++) {
      try {
        const result = await call(slots[i].model);
        wrapper.lastServedBy = slots[i].label;
        return result;
      } catch (error) {
        if (isAbort(error)) throw error; // user pressed Stop: do not fall through
        lastError = error;
        wrapper.failures.push({ model: slots[i].label, error: describe(error) });
        start = Math.min(i + 1, slots.length - 1);
      }
    }
    throw lastError;
  }

  return wrapper;
}

function isAbort(error: unknown) {
  return error instanceof Error && (error.name === 'AbortError' || /aborted/i.test(error.message));
}

export function describe(error: unknown): string {
  const e = error as { statusCode?: number; message?: string };
  if (e?.statusCode === 429) return 'rate limit / free-tier quota reached (429)';
  if (e?.statusCode && e.statusCode >= 500) return `provider error (${e.statusCode})`;
  return (e?.message ?? String(error)).slice(0, 160);
}

/**
 * Step budget by message complexity: a plain "are we meeting at 5?" does not
 * need 10 model calls. Fewer steps = fewer requests against the daily quota.
 */
export function stepBudget(complexity: number): number {
  return [4, 8, 10, 10][complexity] ?? 10;
}
