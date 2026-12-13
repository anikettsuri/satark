'use client';

import { History, X } from 'lucide-react';
import type { HistoryItem } from '@/backend/agent/tools';
import { VERDICT_STYLE, cn, timeAgo } from './ui';

/** Past investigations from this browser (memory across sessions). */
export function HistoryDrawer({ open, onClose, items }: { open: boolean; onClose: () => void; items: HistoryItem[] }) {
  return (
    <div className={cn('fixed inset-0 z-50 transition', open ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!open}>
      <div onClick={onClose} className={cn('absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity', open ? 'opacity-100' : 'opacity-0')} />
      <aside
        className={cn(
          'paper absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l-2 border-ink bg-cream transition-transform duration-300',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <p className="flex items-center gap-2 font-semibold text-slate-900">
            <History className="h-4 w-4 text-blue-600" /> Your past checks
          </p>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <p className="mt-10 text-center text-sm text-slate-500">No checks yet. Your investigations will appear here, even after you close the tab.</p>
          ) : (
            <ul className="space-y-2.5">
              {items.map((it) => {
                const s = VERDICT_STYLE[it.verdict];
                return (
                  <li key={it.id} className="brutal-sm rounded-xl bg-white p-3.5">
                    <div className="flex items-center gap-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold text-white', s.bg)}>{s.label}</span>
                      <span className="text-[12px] tabular-nums text-slate-500">risk {it.riskScore}</span>
                      <span className="ml-auto text-[11px] text-slate-400">{timeAgo(it.at)}</span>
                    </div>
                    <p className="mt-2 text-[13.5px] font-medium text-slate-800">{it.headline}</p>
                    <p className="mt-1 line-clamp-2 text-[12.5px] text-slate-500">“{it.snippet}”</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
