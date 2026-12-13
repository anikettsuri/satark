'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from 'ai';
import { Bot, CircleCheck, History, Plus, RotateCcw, ScanLine, Shield, Square, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReplyLanguage } from '@/backend/agent/prompt';
import type { HistoryItem } from '@/backend/agent/tools';
import type { FallbackData, SatarkUIMessage, TraceData } from '@/backend/agent/types';
import type { GuardedVerdict } from '@/backend/agent/verdict';
import type { PreScan } from '@/backend/prescan';
import { ApprovalCard } from './ApprovalCard';
import { BgPattern } from './BgPattern';
import { Logo } from './Logo';
import { Composer } from './Composer';
import { HistoryDrawer } from './HistoryDrawer';
import { PrescanCard } from './PrescanCard';
import { ToolCard, type GenericToolPart } from './ToolCard';
import { TracePanel } from './TracePanel';
import { Card, SectionTitle, Spinner, cn } from './ui';
import { VerdictPanel, VerdictSkeleton } from './VerdictPanel';

const RUNNING_LABEL: Record<string, string> = {
  'tool-inspect_link': 'Opening the link safely…',
  'tool-check_domain': 'Looking up who registered the domain…',
  'tool-check_phone': 'Tracing the phone number…',
  'tool-check_upi': 'Checking the UPI ID…',
  'tool-search_scam_patterns': 'Comparing with known scam patterns…',
  'tool-submit_verdict': 'Writing the verdict…',
};

/** A random id kept in this browser, so history survives reloads. Empty during server rendering. */
function readUserId() {
  let v = localStorage.getItem('satark_uid');
  if (!v) {
    v = crypto.randomUUID();
    localStorage.setItem('satark_uid', v);
  }
  return v;
}
const noSubscribe = () => () => {};
function useUserId() {
  return useSyncExternalStore(noSubscribe, readUserId, () => '');
}

type HistoryResponse = { items: HistoryItem[]; status: { models: string[]; storage: string } };
async function fetchHistory(userId: string): Promise<HistoryResponse | null> {
  if (!userId) return null;
  try {
    const res = await fetch('/api/history', { headers: { 'x-satark-user': userId } });
    return (await res.json()) as HistoryResponse;
  } catch {
    return null; // history is optional
  }
}

function errorText(error: Error | undefined) {
  if (!error) return '';
  try {
    return (JSON.parse(error.message) as { error?: string }).error ?? error.message;
  } catch {
    return error.message || 'Something went wrong.';
  }
}

export function SatarkApp() {
  const userId = useUserId();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [serverStatus, setServerStatus] = useState<{ models: string[]; storage: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [stoppedByUser, setStoppedByUser] = useState(false);

  const applyHistory = useCallback((data: HistoryResponse | null) => {
    if (!data) return;
    setHistory(data.items);
    setServerStatus(data.status);
  }, []);
  const refreshHistory = useCallback(() => fetchHistory(userId).then(applyHistory), [userId, applyHistory]);

  useEffect(() => {
    let cancelled = false;
    fetchHistory(userId).then((data) => {
      if (!cancelled) applyHistory(data);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, applyHistory]);

  const transport = useMemo(
    () => new DefaultChatTransport<SatarkUIMessage>({ api: '/api/investigate', headers: () => ({ 'x-satark-user': userId }) }),
    [userId],
  );

  const { messages, sendMessage, setMessages, status, stop, error, regenerate, clearError, addToolApprovalResponse } = useChat<SatarkUIMessage>({
    transport,
    // After the user approves/denies report_scam, continue the same investigation automatically.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: () => refreshHistory(),
  });

  const running = status === 'submitted' || status === 'streaming';
  const demoMode = serverStatus?.models[0]?.startsWith('mock/') ?? false;
  const liveModel = !demoMode && serverStatus?.models[0] ? serverStatus.models[0].split('/')[1] : null;

  const start = (text: string, sender: string, language: ReplyLanguage) => {
    setStoppedByUser(false);
    clearError();
    setMessages([]);
    sendMessage({ text, metadata: { sender: sender || undefined, language } });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const halt = () => {
    setStoppedByUser(true);
    stop();
  };

  const retry = () => {
    setStoppedByUser(false);
    clearError();
    regenerate();
  };

  const reset = () => {
    if (running) stop();
    setStoppedByUser(false);
    clearError();
    setMessages([]);
  };

  // ---- derive the investigation view from the streamed message parts ----
  const userMsg = messages.find((m) => m.role === 'user');
  const assistant = messages.find((m) => m.role === 'assistant');
  const parts = assistant?.parts ?? [];
  const messageText = userMsg?.parts.map((p) => (p.type === 'text' ? p.text : '')).join('') ?? '';

  const preScan = parts.find((p) => p.type === 'data-prescan')?.data as PreScan | undefined;
  const streamedTraces = parts.filter((p) => p.type === 'data-trace').map((p) => p.data as TraceData);
  // A stopped or failed stream never receives the server's final trace update.
  const lastTrace = streamedTraces.at(-1);
  const traces =
    !running && lastTrace?.status === 'running'
      ? [...streamedTraces.slice(0, -1), { ...lastTrace, status: (stoppedByUser ? 'stopped' : 'error') as TraceData['status'] }]
      : streamedTraces;
  const fallback = parts.find((p) => p.type === 'data-fallback')?.data as FallbackData | undefined;
  const verdictPart = parts.find((p) => p.type === 'tool-submit_verdict' && p.state === 'output-available') as GenericToolPart | undefined;
  const verdictOut = verdictPart?.output as (GuardedVerdict & { error?: string }) | undefined;
  const verdict = verdictOut && !verdictOut.error ? verdictOut : undefined;

  const lastRunning = [...parts].reverse().find((p) => p.type.startsWith('tool-') && 'state' in p && (p.state === 'input-available' || p.state === 'input-streaming'));
  const stepLabel = lastRunning ? RUNNING_LABEL[lastRunning.type] ?? 'Investigating…' : status === 'submitted' ? 'Starting the investigation…' : 'Thinking about what to check next…';

  return (
    <div className="relative isolate min-h-screen">
      <BgPattern />
      <header className="sticky top-0 z-40 border-b-2 border-white/15 bg-night/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5">
          <button onClick={reset} aria-label="Satark home">
            <Logo />
          </button>
          <div className="ml-auto flex items-center gap-2">
            {serverStatus && (
              <span
                title={demoMode ? 'No AI key configured: a scripted stand-in model runs the same tools. Add a free Gemini key for real AI reasoning.' : undefined}
                className="paper hidden items-center gap-1.5 rounded-full border-2 border-ink bg-white px-3 py-1 text-[12px] font-semibold sm:inline-flex"
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', liveModel ? 'bg-emerald-500' : 'bg-amber-500')} />
                {liveModel ? `AI online · ${liveModel}` : demoMode ? 'Demo mode · no AI key' : 'AI offline · rule-based mode'}
              </span>
            )}
            <button
              onClick={() => {
                refreshHistory();
                setHistoryOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/10"
            >
              <History className="h-4 w-4" /> History
              {history.length > 0 && <span className="rounded-full bg-white px-1.5 text-[11px] font-semibold text-ink">{history.length}</span>}
            </button>
            {messages.length > 0 && (
              <button onClick={reset} className="brutal-sm brutal-press inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-bold text-white [--shadow:#fff]">
                <Plus className="h-4 w-4" /> New check
              </button>
            )}
          </div>
        </div>
      </header>

      {messages.length === 0 ? (
        <>
          <Composer onSubmit={start} disabled={!userId} />
          <HowItWorks />
        </>
      ) : (
        <main className="mx-auto max-w-6xl px-5 py-8">
          {/* Message under investigation */}
          <Card className="mb-6 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <ScanLine className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-slate-400">
                  Message under investigation{userMsg?.metadata?.sender ? ` · from ${userMsg.metadata.sender}` : ''}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[14px] text-slate-700">{messageText}</p>
              </div>
              {running ? (
                <button onClick={halt} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                  <Square className="h-3.5 w-3.5 fill-current" /> Stop
                </button>
              ) : (
                status === 'ready' &&
                !verdict &&
                !fallback && (
                  <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                    <RotateCcw className="h-3.5 w-3.5" /> Run again
                  </button>
                )
              )}
            </div>
          </Card>

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            {/* Left: live agent timeline */}
            <section className="min-w-0">
              <SectionTitle
                icon={<Bot className="h-4 w-4 text-accent-light" />}
                right={running ? <span className="flex items-center gap-2 text-[12px] text-accent-light"><Spinner className="h-3.5 w-3.5" /> live</span> : null}
              >
                Investigation
              </SectionTitle>
              <ol className="timeline-line relative space-y-3">
                {parts.map((part, i) => {
                  if (part.type === 'data-prescan') return <PrescanCard key="prescan" scan={part.data} />;
                  if (part.type === 'text' && part.text.trim()) {
                    return (
                      <li key={`t${i}`} className="animate-fade-up relative pl-12">
                        <span className="absolute left-0 top-1 flex h-10 w-10 items-center justify-center rounded-xl border-2 border-ink bg-accent text-white">
                          <Bot className="h-[18px] w-[18px]" />
                        </span>
                        <p className="paper rounded-xl rounded-tl-sm border-2 border-ink bg-[#e9e7ff] px-3.5 py-2.5 text-[14px] leading-relaxed">{part.text}</p>
                      </li>
                    );
                  }
                  if (part.type === 'tool-report_scam') {
                    return (
                      <ApprovalCard
                        key={part.toolCallId}
                        part={part as unknown as GenericToolPart & { approval?: { id: string; isAutomatic?: boolean } }}
                        busy={running}
                        onRespond={(id, approved) => addToolApprovalResponse({ id, approved })}
                      />
                    );
                  }
                  if (part.type === 'tool-submit_verdict' && part.state === 'output-available') {
                    return (
                      <li key={part.toolCallId} className="relative pl-12">
                        <span className="absolute left-0 top-0.5 flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                          <CircleCheck className="h-[18px] w-[18px]" />
                        </span>
                        <p className="pt-2.5 text-sm font-semibold text-white">Verdict submitted and safety-checked</p>
                      </li>
                    );
                  }
                  if (part.type.startsWith('tool-')) return <ToolCard key={(part as GenericToolPart).toolCallId} part={part as GenericToolPart} />;
                  return null;
                })}
                {running && (
                  <li className="relative pl-12">
                    <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-blue-300 bg-white">
                      <Spinner />
                    </span>
                    <p className="pt-2.5 text-sm text-white/65">{stepLabel}</p>
                  </li>
                )}
                {stoppedByUser && !running && (
                  <li className="relative pl-12">
                    <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500">
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </span>
                    <p className="pt-2.5 text-sm text-white/65">You stopped the investigation.</p>
                  </li>
                )}
              </ol>
            </section>

            {/* Right: verdict, help, trace */}
            <section className="min-w-0 space-y-4 lg:sticky lg:top-24">
              <SectionTitle icon={<Shield className="h-4 w-4 text-accent-light" />}>Verdict</SectionTitle>
              {error && (
                <Card className="border-rose-200 p-5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-rose-700">
                    <TriangleAlert className="h-4 w-4" /> {verdict || fallback ? 'The investigation was interrupted' : 'Could not complete the investigation'}
                  </p>
                  <p className="mt-1.5 text-[13.5px] text-slate-600">{errorText(error)}</p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={retry} className="brutal-sm brutal-press inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white">
                      <RotateCcw className="h-3.5 w-3.5" /> Retry
                    </button>
                    <button onClick={reset} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      Edit message
                    </button>
                  </div>
                </Card>
              )}
              {verdict ? (
                <VerdictPanel verdict={verdict} message={messageText} preScan={preScan} />
              ) : fallback ? (
                <VerdictPanel verdict={fallback.verdict} message={messageText} preScan={preScan} isFallback fallbackReason={fallback.reason} />
              ) : running ? (
                <VerdictSkeleton step={stepLabel} />
              ) : !error ? (
                <Card className="p-6 text-center">
                  <p className="font-semibold text-slate-900">{stoppedByUser ? 'Investigation stopped' : 'No verdict yet'}</p>
                  <p className="mx-auto mt-1 max-w-sm text-[13.5px] text-slate-500">
                    The agent did not finish, so there is no verdict. Until you check it, treat the message as suspicious: don&apos;t click links or share OTPs.
                  </p>
                  <button onClick={retry} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800">
                    <RotateCcw className="h-3.5 w-3.5" /> Run again
                  </button>
                </Card>
              ) : null}
              <TracePanel traces={traces} />
            </section>
          </div>
        </main>
      )}

      <footer className="border-t-2 border-white/15 bg-night">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-[12.5px] text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>Satark is an assistive tool and can be wrong. If you lost money, call <b className="text-white">1930</b> immediately.</p>
          <p>
            Tools also available to AI assistants over MCP at <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11.5px]">/api/mcp</code>
          </p>
        </div>
      </footer>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} items={history} />
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { n: '01', title: 'Pre-scan', body: 'Code extracts links, numbers, UPI IDs, pressure tactics and AI-manipulation attempts instantly, with no AI involved.' },
    { n: '02', title: 'Agent investigates', body: 'The AI decides what to check: follows links, looks up domain age, detects look-alikes, traces numbers, searches scam patterns.' },
    { n: '03', title: 'Guarded verdict', body: 'A structured verdict, checked by code: every red flag must come from a real tool result. Manipulated messages can never pass as safe.' },
    { n: '04', title: 'You decide', body: 'Get clear next steps and a ready complaint. Sharing scam indicators with other users happens only with your approval.' },
  ];
  return (
    <section id="how" className="mx-auto max-w-6xl px-5 py-16">
      <p className="text-center text-[12px] font-bold uppercase tracking-[0.16em] text-accent-light">How the agent works</p>
      <h2 className="mt-2 text-center text-3xl font-bold tracking-tight sm:text-4xl">Plan, investigate, verify, then you decide</h2>
      <div className="mt-10 grid gap-4 md:grid-cols-4">
        {steps.map((s) => (
          <Card key={s.n} className="brutal-press p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-ink bg-accent text-sm font-bold text-white">{s.n}</span>
            <p className="mt-3 text-lg font-bold">{s.title}</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">{s.body}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}
