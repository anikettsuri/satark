import { createUIMessageStreamResponse, validateUIMessages } from 'ai';
import { investigate } from '@/backend/agent/run';
import { createAgentTools, createRunState } from '@/backend/agent/tools';
import { MetadataSchema, type SatarkUIMessage } from '@/backend/agent/types';
import { preScan } from '@/backend/prescan';
import { getClientIp, getUserId, rateLimit } from '@/backend/request';

export const maxDuration = 60;

const MAX_MESSAGE_CHARS = 4000;

const json = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status });

export async function POST(req: Request) {
  let body: { messages?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, 'Invalid JSON body');
  }

  // Input validation: shape of every message, metadata and every tool part is
  // checked against the same Zod schemas the agent uses.
  let messages: SatarkUIMessage[];
  try {
    const toolSchemas = createAgentTools(createRunState('validation', '', preScan('')));
    messages = await validateUIMessages<SatarkUIMessage>({
      messages: body.messages,
      // Only the user message carries metadata; assistant messages have none.
      metadataSchema: MetadataSchema.optional(),
      tools: toolSchemas,
    });
  } catch (error) {
    console.warn(JSON.stringify({ evt: 'validation_failed', error: error instanceof Error ? error.message.slice(0, 600) : String(error) }));
    return json(400, 'Invalid request: messages failed validation');
  }

  if (messages.length === 0 || messages.length > 4 || messages[0].role !== 'user') {
    return json(400, 'An investigation starts with exactly one user message');
  }
  const text = messages[0].parts.map((p) => (p.type === 'text' ? p.text : '')).join('').trim();
  if (text.length < 5) return json(400, 'Please paste the full message you received (at least a few words).');
  if (text.length > MAX_MESSAGE_CHARS) return json(413, `Message is too long (max ${MAX_MESSAGE_CHARS} characters).`);

  // Rate limiting protects the free-tier LLM quota on the public deployment.
  // Each visitor IP gets its own budget; local development is never limited.
  const isNewInvestigation = messages.length === 1;
  if (isNewInvestigation && process.env.NODE_ENV === 'production') {
    const limit = await rateLimit(`inv:${getClientIp(req)}`, Number(process.env.RATE_LIMIT_PER_10_MIN ?? 30), 600);
    if (!limit.ok) {
      return json(429, `You have run many checks in a short time. Please try again in ${Math.ceil(limit.resetIn / 60)} minute(s).`);
    }
  }

  const stream = investigate({ messages, userId: getUserId(req), abortSignal: req.signal });
  return createUIMessageStreamResponse({ stream });
}
