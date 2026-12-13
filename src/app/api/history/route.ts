import type { HistoryItem } from '@/backend/agent/tools';
import { availableModels } from '@/backend/agent/models';
import { getUserId } from '@/backend/request';
import { getStore } from '@/backend/store';

/** The browser's past investigations (memory across sessions) + server status. */
export async function GET(req: Request) {
  const userId = getUserId(req);
  const store = getStore();
  const items = userId === 'anonymous' ? [] : await store.list<HistoryItem>(`history:${userId}`, 20);
  return Response.json({
    items,
    status: {
      models: availableModels().map((m) => m.label),
      storage: store.kind,
    },
  });
}
