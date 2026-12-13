import type { InferUITools, UIMessage } from 'ai';
import { z } from 'zod';
import type { Legitimacy } from '../legitimacy';
import type { PreScan } from '../prescan';
import type { SatarkTools } from './tools';
import type { GuardedVerdict } from './verdict';

export const MetadataSchema = z.object({
  sender: z.string().max(80).optional(),
  language: z.enum(['English', 'Hindi', 'Hinglish']).default('English'),
});
export type SatarkMetadata = z.infer<typeof MetadataSchema>;

/** Observability data streamed to the UI's "Trace" panel. */
export interface TraceData {
  modelChain: string[];
  stepBudget: number;
  calls: { step: number; model: string; inputTokens: number; outputTokens: number; cachedTokens: number; ms: number; finish: string }[];
  tools: { name: string; ms: number; ok: boolean; cached: boolean }[];
  fallbacks: { model: string; error: string }[];
  status: 'running' | 'done' | 'error' | 'stopped';
  totalMs: number;
}

export interface FallbackData {
  reason: string;
  verdict: GuardedVerdict;
}

export type SatarkDataParts = {
  prescan: PreScan & { legit?: Legitimacy };
  trace: TraceData;
  fallback: FallbackData;
};

export type SatarkUIMessage = UIMessage<SatarkMetadata, SatarkDataParts, InferUITools<SatarkTools>>;
