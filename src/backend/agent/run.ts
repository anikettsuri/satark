import { convertToModelMessages, createUIMessageStream, isStepCount, streamText, toUIMessageStream } from 'ai';
import { makeBoundary } from '../guardrails/injection';
import { preScan } from '../prescan';
import { assessLegitimacy } from '../legitimacy';
import { ruleBasedVerdict } from './fallback';
import { availableModels, describe, stepBudget, withFallback } from './models';
import { buildInvestigationPrompt, INSTRUCTIONS } from './prompt';
import { createAgentTools, createRunState, registrable, type RunState } from './tools';
import type { SatarkUIMessage, TraceData } from './types';

/**
 * One investigation = one call to this function. It streams a UI message made of:
 *   data-prescan  -> instant deterministic findings
 *   text + tool-* -> the agent's live reasoning and tool calls (the timeline)
 *   data-trace    -> tokens, latency and tool timings (observability)
 *   data-fallback -> rule-based verdict if the AI could not finish
 *
 * A second call happens only after the user approves/denies report_scam
 * (human-in-the-loop). That call is a "continuation" of the same message.
 */
export function investigate(opts: { messages: SatarkUIMessage[]; userId: string; abortSignal: AbortSignal }) {
  const { messages, userId, abortSignal } = opts;
  const first = messages[0];
  const text = first.parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n').trim();
  const meta = first.metadata ?? { language: 'English' as const };
  const isContinuation = messages[messages.length - 1].role === 'assistant';

  const scan = preScan(`${meta.sender ?? ''}\n${text}`);
  const legit = assessLegitimacy(text, scan, meta.sender);
  const state = createRunState(userId, text, scan, legit);
  hydrateFromHistory(state, messages);
  const budget = stepBudget(scan.complexity);
  const slots = availableModels();

  return createUIMessageStream<SatarkUIMessage>({
    originalMessages: messages,
    onError: (error) => describe(error),
    execute: async ({ writer }) => {
      writer.write({ type: 'start' });
      if (!isContinuation) writer.write({ type: 'data-prescan', id: 'prescan', data: { ...scan, legit } });

      const writeFallback = (reason: string) =>
        writer.write({ type: 'data-fallback', id: 'fallback', data: { reason, verdict: ruleBasedVerdict(text, scan, legit) } });

      if (slots.length === 0) {
        writeFallback('No AI model is configured on the server (set GOOGLE_GENERATIVE_AI_API_KEY or GROQ_API_KEY).');
        writer.write({ type: 'finish' });
        return;
      }

      const model = withFallback(slots);
      const started = Date.now();
      const trace: TraceData = {
        modelChain: slots.map((s) => s.label),
        stepBudget: budget,
        calls: [],
        tools: [],
        fallbacks: model.failures,
        status: 'running',
        totalMs: 0,
      };
      const traceId = isContinuation ? 'trace-approval' : 'trace';
      const pushTrace = () => {
        trace.totalMs = Date.now() - started;
        writer.write({ type: 'data-trace', id: traceId, data: structuredClone(trace) });
      };
      pushTrace();

      // The model never sees the raw user message: it sees it wrapped in a random
      // boundary, together with the trustworthy pre-scan (see prompt.ts).
      const prompt = buildInvestigationPrompt({ message: text, sender: meta.sender, language: meta.language, preScan: scan, legit, boundary: makeBoundary() });
      const modelMessages = await convertToModelMessages(
        messages.map((m, i) => (i === 0 ? { ...m, parts: [{ type: 'text' as const, text: prompt }] } : m)),
      );

      let lastError: unknown = null;
      const result = streamText({
        model,
        instructions: INSTRUCTIONS,
        messages: modelMessages,
        tools: createAgentTools(state),
        // Human-in-the-loop: writing to the shared community blocklist affects other
        // users, so it always waits for an explicit click. Approvals are HMAC-signed
        // by the server so a modified client cannot forge one.
        toolApproval: { report_scam: 'user-approval' },
        experimental_toolApprovalSecret: process.env.TOOL_APPROVAL_SECRET,
        stopWhen: isStepCount(budget),
        // Safety net: on the last allowed step, force the structured verdict.
        prepareStep: ({ stepNumber }) =>
          !state.verdict && !isContinuation && stepNumber >= budget - 1
            ? { toolChoice: { type: 'tool', toolName: 'submit_verdict' }, activeTools: ['submit_verdict'] }
            : {},
        temperature: 0.2,
        maxRetries: 1,
        abortSignal,
        onLanguageModelCallEnd: ({ usage, performance, finishReason }) => {
          trace.calls.push({
            step: trace.calls.length + 1,
            model: model.lastServedBy,
            inputTokens: usage.inputTokens ?? 0,
            outputTokens: usage.outputTokens ?? 0,
            cachedTokens: usage.inputTokenDetails?.cacheReadTokens ?? 0,
            ms: Math.round(performance?.responseTimeMs ?? 0),
            finish: String(finishReason),
          });
          pushTrace();
        },
        onToolExecutionEnd: ({ toolCall, toolExecutionMs, toolOutput }) => {
          const output = toolOutput.type === 'tool-result' ? (toolOutput.output as Record<string, unknown>) : null;
          trace.tools.push({
            name: toolCall.toolName,
            ms: Math.round(toolExecutionMs),
            ok: toolOutput.type === 'tool-result' && !output?.error,
            cached: Boolean(output?.cached),
          });
          pushTrace();
        },
        onError: ({ error }) => {
          lastError = error;
        },
        onAbort: () => {
          trace.status = 'stopped';
        },
      });

      writer.merge(toUIMessageStream({ stream: result.stream, sendStart: false, sendFinish: false, onError: describe }));

      // Wait for the agent loop to end (success, error or stop), then write the
      // closing parts. Writing here (not in callbacks) guarantees ordering.
      const [steps] = await Promise.allSettled([result.steps]);
      if (trace.status === 'running') trace.status = lastError ? 'error' : 'done';
      pushTrace();
      if (!state.verdict && !isContinuation && trace.status !== 'stopped') {
        writeFallback(lastError ? `AI unavailable: ${describe(lastError)}` : 'The AI agent finished without a verdict.');
      }
      console.log(
        JSON.stringify({
          evt: 'investigation_end',
          status: trace.status,
          steps: steps.status === 'fulfilled' ? steps.value.length : 0,
          tokens: trace.calls.reduce((n, c) => n + c.inputTokens + c.outputTokens, 0),
          ms: trace.totalMs,
          tools: trace.tools.map((t) => t.name),
          fallbacks: trace.fallbacks,
        }),
      );
      writer.write({ type: 'finish' });
    },
  });
}

/**
 * On a continuation request the server has no memory of the first request
 * (stateless serverless functions), so we rebuild what the tools found from the
 * message history. This is what report_scam is validated against.
 */
function hydrateFromHistory(state: RunState, messages: SatarkUIMessage[]) {
  for (const m of messages) {
    if (m.role !== 'assistant') continue;
    for (const part of m.parts) {
      if (!('state' in part) || part.state !== 'output-available') continue;
      if (part.type === 'tool-inspect_link' && 'finalDomain' in part.output && part.output.finalDomain) state.found.domain.add(registrable(part.output.finalDomain));
      if (part.type === 'tool-check_domain' && 'registrableDomain' in part.output) state.found.domain.add(part.output.registrableDomain);
      if (part.type === 'tool-check_phone' && 'e164' in part.output && part.output.e164) state.found.phone.add(part.output.e164);
      if (part.type === 'tool-check_upi' && 'vpa' in part.output) state.found.upi.add(part.output.vpa);
    }
  }
}
