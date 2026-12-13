import { getStore } from '../store';

/**
 * Community blocklist: memory shared across all users and sessions.
 * When one person confirms a scam (with explicit approval in the UI), the
 * domains, numbers and UPI IDs are recorded, and the next person who receives
 * the same message sees "reported by N Satark users".
 */

export type IndicatorType = 'domain' | 'phone' | 'upi';

interface ReportRecord {
  count: number;
  category: string;
  lastReportedAt: string;
}

const key = (type: IndicatorType, value: string) => `report:${type}:${value.toLowerCase().trim()}`;

export async function getReportCount(type: IndicatorType, value: string): Promise<number> {
  const record = await getStore().get<ReportRecord>(key(type, value));
  return record?.count ?? 0;
}

export async function addReport(
  type: IndicatorType,
  value: string,
  category: string,
  reporterId: string,
): Promise<{ value: string; type: IndicatorType; total: number; duplicate: boolean }> {
  const store = getStore();
  // One report per browser per indicator, so a single user cannot inflate counts.
  const dedupeKey = `${key(type, value)}:by:${reporterId}`;
  if (await store.get<boolean>(dedupeKey)) {
    return { value, type, total: await getReportCount(type, value), duplicate: true };
  }
  const current = (await store.get<ReportRecord>(key(type, value))) ?? { count: 0, category, lastReportedAt: '' };
  const next: ReportRecord = { count: current.count + 1, category, lastReportedAt: new Date().toISOString() };
  await store.set(key(type, value), next);
  await store.set(dedupeKey, true, 90 * 86400);
  return { value, type, total: next.count, duplicate: false };
}
