import { DailyScreenTimeRecord, RawUsageEvent } from './types';

export function toDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLast7DateKeys(nowMs: number): string[] {
  const keys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowMs);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    keys.push(toDateKey(d.getTime()));
  }
  return keys;
}

function nextLocalMidnightMs(tsMs: number): number {
  const d = new Date(tsMs);
  d.setHours(24, 0, 0, 0);
  return d.getTime();
}

function addIntervalSplitByDay(
  buckets: Map<string, DailyScreenTimeRecord>,
  packageName: string,
  startMs: number,
  endMs: number,
  countSession: boolean,
): void {
  if (endMs <= startMs) return;
  let cursor = startMs;
  let firstSlice = true;
  while (cursor < endMs) {
    const dayEnd = nextLocalMidnightMs(cursor);
    const sliceEnd = Math.min(endMs, dayEnd);
    const dateKey = toDateKey(cursor);
    const mapKey = `${dateKey}::${packageName}`;
    const existing = buckets.get(mapKey);
    if (existing) {
      existing.durationMs += sliceEnd - cursor;
      if (countSession && firstSlice) {
        existing.sessionsCount += 1;
      }
    } else {
      buckets.set(mapKey, {
        dateKey,
        packageName,
        durationMs: sliceEnd - cursor,
        sessionsCount: countSession && firstSlice ? 1 : 0,
      });
    }
    cursor = sliceEnd;
    firstSlice = false;
  }
}

/**
 * Pure screen-time calculator built strictly from ACTIVITY_RESUMED / ACTIVITY_PAUSED pairs
 * (never UsageStats aggregate totals). Splits sessions crossing midnight cleanly, closes
 * open apps on SCREEN_OFF or duplicate resume, and caps still-active foreground apps at windowEndMs.
 */
export function computeDailyTotalsFromEvents(
  events: RawUsageEvent[],
  windowEndMs: number,
): DailyScreenTimeRecord[] {
  const sorted = [...events].sort((a, b) => a.timestampMs - b.timestampMs);
  const openResumes = new Map<string, number>();
  const buckets = new Map<string, DailyScreenTimeRecord>();

  for (const ev of sorted) {
    if (ev.timestampMs > windowEndMs) continue;

    if (ev.eventType === 'SCREEN_OFF') {
      for (const [pkg, startMs] of openResumes.entries()) {
        addIntervalSplitByDay(buckets, pkg, startMs, ev.timestampMs, true);
      }
      openResumes.clear();
      continue;
    }

    if (ev.eventType === 'RESUMED') {
      const priorStart = openResumes.get(ev.packageName);
      if (priorStart !== undefined) {
        // Close dangling resume for same package before starting new one
        addIntervalSplitByDay(buckets, ev.packageName, priorStart, ev.timestampMs, true);
      }
      openResumes.set(ev.packageName, ev.timestampMs);
      continue;
    }

    if (ev.eventType === 'PAUSED') {
      const startMs = openResumes.get(ev.packageName);
      if (startMs !== undefined) {
        addIntervalSplitByDay(buckets, ev.packageName, startMs, ev.timestampMs, true);
        openResumes.delete(ev.packageName);
      }
      // Unmatched PAUSED events are ignored cleanly.
    }
  }

  // Cap any app still open at windowEndMs
  for (const [pkg, startMs] of openResumes.entries()) {
    addIntervalSplitByDay(buckets, pkg, startMs, windowEndMs, true);
  }

  return Array.from(buckets.values()).sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
    return b.durationMs - a.durationMs;
  });
}

export function mergeDailyTotals(
  existing: DailyScreenTimeRecord[],
  incoming: DailyScreenTimeRecord[],
): DailyScreenTimeRecord[] {
  const map = new Map<string, DailyScreenTimeRecord>();
  for (const rec of existing) {
    map.set(`${rec.dateKey}::${rec.packageName}`, { ...rec });
  }
  for (const rec of incoming) {
    const key = `${rec.dateKey}::${rec.packageName}`;
    const prev = map.get(key);
    if (!prev || rec.durationMs >= prev.durationMs) {
      map.set(key, { ...rec });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}
