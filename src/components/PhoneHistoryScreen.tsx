import { useState } from 'react';
import {
  DailyScreenTimeRecord,
  EmergencyUnlockRecord,
  ManagedAppConfig,
  SessionHistoryRecord,
} from '../domain/types';
import { getLast7DateKeys, toDateKey } from '../domain/usageEventsCalculator';

interface PhoneHistoryScreenProps {
  apps: ManagedAppConfig[];
  dailyScreenTime: DailyScreenTimeRecord[];
  sessionHistory: SessionHistoryRecord[];
  emergencyUnlocks: EmergencyUnlockRecord[];
  nowMs: number;
}

export function PhoneHistoryScreen({
  apps,
  dailyScreenTime,
  sessionHistory,
  emergencyUnlocks,
  nowMs,
}: PhoneHistoryScreenProps) {
  const [range, setRange] = useState<'today' | '7d'>('today');
  const todayKey = toDateKey(nowMs);
  const weekKeys = getLast7DateKeys(nowMs);
  const weekSet = new Set(weekKeys);

  const labelByPkg = new Map(apps.map((a) => [a.packageName, a.label]));
  const budgetByPkg = new Map(apps.map((a) => [a.packageName, a.dailyBudgetMinutes]));

  const relevantDaily = dailyScreenTime.filter((d) =>
    range === 'today' ? d.dateKey === todayKey : weekSet.has(d.dateKey),
  );

  // Aggregate per app for the selected range
  const minutesByPkg = new Map<string, number>();
  for (const row of relevantDaily) {
    minutesByPkg.set(
      row.packageName,
      (minutesByPkg.get(row.packageName) ?? 0) + Math.round(row.durationMs / 60_000),
    );
  }
  const appRows = Array.from(minutesByPkg.entries())
    .map(([pkg, mins]) => ({
      packageName: pkg,
      label: labelByPkg.get(pkg) ?? pkg,
      minutes: mins,
      budget: range === 'today' ? budgetByPkg.get(pkg) ?? null : null,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const totalMinutes = appRows.reduce((sum, r) => sum + r.minutes, 0);
  const maxMinutes = Math.max(1, ...appRows.map((r) => Math.max(r.minutes, r.budget ?? 0)));

  const relevantSessions = sessionHistory.filter((s) =>
    range === 'today' ? s.dateKey === todayKey : weekSet.has(s.dateKey),
  );
  const keptCount = relevantSessions.filter((s) => s.outcome === 'KEPT').length;
  const overrunCount = relevantSessions.filter((s) => s.outcome === 'OVERRUN').length;
  const extensionsCount = relevantSessions.filter((s) => s.extensionMinutes > 0).length;

  const relevantUnlocks = emergencyUnlocks.filter((u) =>
    range === 'today' ? u.dateKey === todayKey : weekSet.has(u.dateKey),
  );

  // 7-day stacked totals for quick rhythm view
  const dailyBarTotals = weekKeys.map((dateKey) => {
    const mins = dailyScreenTime
      .filter((d) => d.dateKey === dateKey)
      .reduce((sum, r) => sum + Math.round(r.durationMs / 60_000), 0);
    const dayLabel = new Date(`${dateKey}T12:00:00`).toLocaleDateString('en-US', {
      weekday: 'narrow',
    });
    return { dateKey, dayLabel, mins };
  });
  const maxDayMins = Math.max(1, ...dailyBarTotals.map((d) => d.mins));

  return (
    <div className="space-y-4 px-4 py-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight text-[#171917]">History</h2>
          <p className="mt-0.5 text-[11px] text-[#585D59]">
            From RESUMED/PAUSED events · Saved locally
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-[#EEEEEA] p-0.5 shrink-0">
          {(
            [
              ['today', 'Today'],
              ['7d', '7 days'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRange(id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                range === id
                  ? 'bg-white text-[#171917] shadow-xs'
                  : 'text-[#585D59] hover:text-[#171917]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-4 gap-2 rounded-xl border border-[#E2E4DF] bg-white p-3 text-center">
        <div>
          <div className="font-mono text-sm font-semibold text-[#171917] tabular-nums">
            {totalMinutes}m
          </div>
          <div className="text-[10px] text-[#585D59]">Screen</div>
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-[#235347] tabular-nums">
            {keptCount}
          </div>
          <div className="text-[10px] text-[#585D59]">Kept</div>
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-[#A62E2E] tabular-nums">
            {overrunCount}
          </div>
          <div className="text-[10px] text-[#585D59]">Overrun</div>
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-[#171917] tabular-nums">
            {extensionsCount}
          </div>
          <div className="text-[10px] text-[#585D59]">Ext.</div>
        </div>
      </div>

      {/* 7-day bar trend when viewing 7 days */}
      {range === '7d' && (
        <div className="rounded-xl border border-[#E2E4DF] bg-white p-3">
          <div className="text-[11px] font-medium text-[#585D59]">Last 7 days total</div>
          <div className="mt-3 grid grid-cols-7 gap-1.5 h-24">
            {dailyBarTotals.map((d) => {
              const heightPct = Math.max(8, Math.round((d.mins / maxDayMins) * 100));
              const isToday = d.dateKey === todayKey;
              return (
                <div key={d.dateKey} className="flex flex-col items-center gap-1 h-full">
                  <span className="font-mono text-[9px] text-[#585D59] tabular-nums">{d.mins}</span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t ${isToday ? 'bg-[#235347]' : 'bg-[#C4D3CE]'}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[#585D59]">{d.dayLabel}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Per-app breakdown */}
      <div>
        <div className="text-xs font-medium text-[#585D59]">
          {range === 'today' ? 'Per app today (vs budget)' : 'Per app (7-day total)'}
        </div>
        <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
          {appRows.length === 0 ? (
            <p className="p-3 text-xs text-[#585D59]">No screen time recorded yet.</p>
          ) : (
            appRows.map((row) => {
              const pct = Math.min(100, Math.round((row.minutes / maxMinutes) * 100));
              const overBudget = row.budget !== null && row.minutes >= row.budget;
              return (
                <div key={row.packageName} className="px-3.5 py-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#171917]">{row.label}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        overBudget ? 'font-semibold text-[#A62E2E]' : 'text-[#585D59]'
                      }`}
                    >
                      {row.minutes}m{row.budget ? ` / ${row.budget}m` : ''}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#EEEEEA]">
                    <div
                      className={`h-1.5 rounded-full ${overBudget ? 'bg-[#A62E2E]' : 'bg-[#235347]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Planned vs Actual sessions */}
      <div>
        <div className="text-xs font-medium text-[#585D59]">Planned vs actual sessions</div>
        <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
          {relevantSessions.length === 0 ? (
            <p className="p-3 text-xs text-[#585D59]">No completed sessions in this range.</p>
          ) : (
            relevantSessions.map((s) => (
              <div key={s.id} className="px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#171917]">{s.appLabel}</span>
                  <span
                    className={`font-medium ${
                      s.outcome === 'KEPT' ? 'text-[#235347]' : 'text-[#A62E2E]'
                    }`}
                  >
                    {s.outcome === 'KEPT' ? 'Kept' : 'Overrun'}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#585D59] tabular-nums">
                  {s.plannedMinutes}m planned · {s.actualMinutes}m actual · {s.purpose}
                </div>
                {s.extensionMinutes > 0 && (
                  <div className="mt-0.5 text-[11px] text-[#9A6008]">
                    Extended +{s.extensionMinutes}m: {s.extensionReason}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Emergency unlocks audit log */}
      {relevantUnlocks.length > 0 && (
        <div>
          <div className="text-xs font-medium text-[#A62E2E]">Emergency unlocks logged</div>
          <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E7C9C9] bg-[#F9EBEB]">
            {relevantUnlocks.map((u) => (
              <div key={u.id} className="px-3.5 py-2.5 text-xs text-[#7B2020]">
                <div className="font-medium">
                  {u.appLabel} · {new Date(u.unlockedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
                <div className="mt-0.5 text-[11px] opacity-90">{u.sentence}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
