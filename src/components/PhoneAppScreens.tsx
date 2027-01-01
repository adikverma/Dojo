import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  Lock,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import { getAllowListReason } from '../domain/allowList';
import { PERSONA_LABELS } from '../domain/personaCopy';
import {
  buildEveningReviewNotification,
  buildMorningPlanNotification,
  buildTodayTimeline,
  suggestNextTask,
} from '../domain/phase3Planner';
import {
  CalendarEventItem,
  FocusBlock,
  ManagedAppConfig,
  PermissionItem,
  Persona,
  SessionHistoryRecord,
  SessionSnapshot,
  SessionState,
  TaskItem,
} from '../domain/types';
import { toDateKey } from '../domain/usageEventsCalculator';

export type PhoneTab = 'Today' | 'Apps' | 'Tasks' | 'History' | 'Health' | 'Settings';

interface TodayScreenProps {
  monitoringEnabled: boolean;
  onToggleMonitoring: (enabled: boolean) => void;
  missingRequiredCount: number;
  session: SessionSnapshot;
  controlledApps: ManagedAppConfig[];
  tasks: TaskItem[];
  calendarEvents: CalendarEventItem[];
  activeFocus: FocusBlock | null;
  sessionHistory: SessionHistoryRecord[];
  nowMs: number;
  calendarGranted: boolean;
  onGoHealth: () => void;
  onGoTasks: () => void;
  onCompleteTask: (taskId: string) => void;
  onLaunchApp: (pkg: string) => void;
}

function fmtClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function PhoneTodayScreen({
  monitoringEnabled,
  onToggleMonitoring,
  missingRequiredCount,
  session,
  controlledApps,
  tasks,
  calendarEvents,
  activeFocus,
  sessionHistory,
  nowMs,
  calendarGranted,
  onGoHealth,
  onGoTasks,
  onCompleteTask,
  onLaunchApp,
}: TodayScreenProps) {
  const [previewNotif, setPreviewNotif] = useState<{ title: string; body: string } | null>(null);

  const showAlert = !monitoringEnabled || missingRequiredCount > 0;
  const visibleEvents = calendarGranted ? calendarEvents : [];
  const { items: timeline, gaps, nextGapMinutes } = buildTodayTimeline(visibleEvents, tasks, nowMs);
  const suggestion = suggestNextTask(tasks, nextGapMinutes);
  const totalGapMinutes = gaps.reduce((sum, g) => sum + g.durationMinutes, 0);
  const todayKey = toDateKey(nowMs);
  const todaySessions = sessionHistory.filter((s) => s.dateKey === todayKey);
  const openTasks = tasks.filter((t) => !t.completed);
  const completedCount = tasks.filter((t) => t.completed).length;

  return (
    <div className="space-y-4 px-4 py-4">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight text-[#171917]">Today</h2>
          <p className="mt-0.5 text-xs text-[#585D59] tabular-nums">
            {fmtClock(nowMs)} · Offline · Screen-on only
          </p>
        </div>
      </div>

      {showAlert && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#E7C9C9] bg-[#F9EBEB] p-3 text-xs text-[#7B2020]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold">
              {!monitoringEnabled
                ? 'Monitoring is paused'
                : `${missingRequiredCount} required permission${missingRequiredCount === 1 ? '' : 's'} missing`}
            </div>
            <p className="mt-0.5 opacity-90">
              {!monitoringEnabled
                ? 'Dojo is letting every app open freely.'
                : 'Open Health check to restore full protection.'}
            </p>
            <button
              type="button"
              onClick={missingRequiredCount > 0 ? onGoHealth : () => onToggleMonitoring(true)}
              className="mt-2 font-semibold underline underline-offset-2"
            >
              {missingRequiredCount > 0 ? 'Open Health check' : 'Resume monitoring'}
            </button>
          </div>
        </div>
      )}

      {activeFocus && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#C8D7D2] bg-[#E8F0ED] p-3 text-xs text-[#173A31]">
          <Shield className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">Focus active: {activeFocus.label}</div>
            <p className="mt-0.5 text-[11px] opacity-90">
              {activeFocus.escalatedPackages.length} selected app
              {activeFocus.escalatedPackages.length === 1 ? '' : 's'} temporarily escalated to Shifu · Strict.
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-y border-[#E2E4DF] py-3">
        <div>
          <div className="text-sm font-medium text-[#171917]">Monitoring</div>
          <div className="text-[11px] text-[#585D59]">
            {monitoringEnabled ? 'Active while unlocked' : 'Switched off'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={monitoringEnabled}
          aria-label="Toggle Dojo monitoring"
          onClick={() => onToggleMonitoring(!monitoringEnabled)}
          className={`relative h-6 w-11 rounded-full transition-colors ${
            monitoringEnabled ? 'bg-[#235347]' : 'bg-[#C8CCC4]'
          }`}
        >
          <span
            className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
              monitoringEnabled ? 'translate-x-[22px]' : 'translate-x-[2px]'
            }`}
          />
        </button>
      </div>

      {/* Suggested next task */}
      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#585D59]">Suggested next task</span>
          <button
            type="button"
            onClick={onGoTasks}
            className="text-[11px] font-medium text-[#235347] hover:underline"
          >
            All tasks
          </button>
        </div>
        {suggestion.task ? (
          <div className="mt-1.5 rounded-xl border border-[#E2E4DF] bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#171917]">{suggestion.task.title}</div>
                <div className="mt-0.5 text-[11px] text-[#585D59] tabular-nums">
                  Due {fmtClock(suggestion.task.deadlineMs)} · {suggestion.task.estimateMinutes}m
                </div>
                <p className="mt-1 text-[10px] leading-snug text-[#727772]">{suggestion.reason}</p>
              </div>
              <button
                type="button"
                onClick={() => onCompleteTask(suggestion.task!.id)}
                className="shrink-0 rounded-lg border border-[#D4D7D1] bg-[#F6F6F3] px-2.5 py-1 text-[11px] font-medium text-[#171917] hover:bg-[#EEEEEA]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-1.5 rounded-xl border border-[#E2E4DF] bg-white p-3 text-xs text-[#585D59]">
            {suggestion.reason}
          </div>
        )}
      </div>

      {/* Today Timeline: events, free gaps, due tasks */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#585D59]">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Timeline</span>
          </span>
          <span className="text-[10px] text-[#727772] tabular-nums">
            {calendarGranted ? `${visibleEvents.length} events · ${totalGapMinutes}m free` : 'Calendar off'}
          </span>
        </div>

        {!calendarGranted && (
          <div className="mt-1.5 rounded-xl border border-[#E2E4DF] bg-[#FAFAF8] p-3 text-[11px] text-[#585D59]">
            Read-only Calendar permission is off. Grant it in{' '}
            <button type="button" onClick={onGoHealth} className="font-medium text-[#235347] underline">
              Health check
            </button>{' '}
            to include synced events and free gaps.
          </div>
        )}

        <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
          {timeline.length === 0 ? (
            <div className="p-3 text-xs text-[#585D59]">No events or due tasks scheduled today.</div>
          ) : (
            timeline.map((item, idx) => {
              if (item.kind === 'EVENT') {
                return (
                  <div key={`ev-${item.event.id}`} className="flex items-start justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#171917] truncate">{item.event.title}</div>
                      <div className="text-[10px] text-[#585D59]">
                        {item.event.calendarName}
                        {item.event.isFocusTrigger ? ' · Focus trigger' : ''}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[#585D59] tabular-nums">
                      {fmtClock(item.startMs)}–{fmtClock(item.endMs)}
                    </span>
                  </div>
                );
              }
              if (item.kind === 'GAP') {
                return (
                  <div key={`gap-${idx}`} className="flex items-center justify-between gap-2 bg-[#FAFAF8] px-3 py-1.5 text-[11px] text-[#585D59]">
                    <span>Free gap</span>
                    <span className="font-mono text-[10px] tabular-nums">
                      {item.durationMinutes}m · {fmtClock(item.startMs)}
                    </span>
                  </div>
                );
              }
              if (item.kind === 'TASK') {
                return (
                  <div key={`task-${item.task.id}`} className="flex items-start justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#235347] truncate">Due: {item.task.title}</div>
                      <div className="text-[10px] text-[#585D59] tabular-nums">
                        {item.task.priority.toLowerCase()} · {item.task.estimateMinutes}m est.
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[#235347] tabular-nums">
                      {fmtClock(item.startMs)}
                    </span>
                  </div>
                );
              }
              return null;
            })
          )}
        </div>
      </div>

      {/* Daily plan / review notification preview */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#585D59]">
            <Bell className="h-3.5 w-3.5" />
            <span>Daily check-ins</span>
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() =>
                setPreviewNotif(
                  buildMorningPlanNotification({
                    eventsCount: visibleEvents.length,
                    openTasks,
                    suggestedTask: suggestion.task,
                    totalGapMinutes,
                  }),
                )
              }
              className="rounded-md border border-[#E2E4DF] bg-white px-2 py-1 text-[10px] font-medium text-[#171917] hover:bg-[#EEEEEA]"
            >
              Morning plan
            </button>
            <button
              type="button"
              onClick={() =>
                setPreviewNotif(
                  buildEveningReviewNotification({
                    completedToday: completedCount,
                    openRemaining: openTasks.length,
                    keptSessions: todaySessions.filter((s) => s.outcome === 'KEPT').length,
                    overrunSessions: todaySessions.filter((s) => s.outcome === 'OVERRUN').length,
                  }),
                )
              }
              className="rounded-md border border-[#E2E4DF] bg-white px-2 py-1 text-[10px] font-medium text-[#171917] hover:bg-[#EEEEEA]"
            >
              Evening review
            </button>
          </div>
        </div>
        {previewNotif && (
          <div className="mt-1.5 rounded-xl border border-[#C8D7D2] bg-[#F6F6F3] p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#171917]">{previewNotif.title}</span>
              <button
                type="button"
                onClick={() => setPreviewNotif(null)}
                className="text-[10px] font-medium text-[#585D59] hover:text-[#171917]"
              >
                Dismiss
              </button>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[#585D59]">{previewNotif.body}</p>
          </div>
        )}
      </div>

      <div>
        <div className="text-xs font-medium text-[#585D59]">Current session</div>
        <div className="mt-1.5 rounded-xl border border-[#E2E4DF] bg-white p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#171917]">{session.state}</span>
            <span className="font-mono text-[11px] text-[#585D59] tabular-nums">
              {session.allocatedMinutes ? `${session.allocatedMinutes}m limit` : 'No timer'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#585D59]">
            {session.state === SessionState.IDLE
              ? 'No controlled app in front. Open one below to test check-in.'
              : `${session.appLabel ?? 'App'} · ${session.purpose ?? 'Waiting for check-in'}`}
          </p>
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-[#585D59]">Controlled apps</div>
        <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
          {controlledApps.map((app) => (
            <button
              key={app.packageName}
              type="button"
              onClick={() => onLaunchApp(app.packageName)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[#F6F6F3]"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#171917]">{app.label}</div>
                <div className="text-[11px] text-[#585D59] tabular-nums">
                  {activeFocus && activeFocus.escalatedPackages.includes(app.packageName)
                    ? 'Shifu (Focus)'
                    : PERSONA_LABELS[app.persona].name}{' '}
                  · {app.usedTodayMinutes}m{app.dailyBudgetMinutes ? ` / ${app.dailyBudgetMinutes}m` : ''} today
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#8A8F89]" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface AppsScreenProps {
  apps: ManagedAppConfig[];
  onToggleApp: (pkg: string) => void;
  onChangePersona: (pkg: string, persona: Persona) => void;
  onChangeBudget: (pkg: string, minutes: number | null) => void;
  onUpdatePurposes: (pkg: string, purposes: string[]) => void;
}

export function PhoneAppsScreen({
  apps,
  onToggleApp,
  onChangePersona,
  onChangeBudget,
  onUpdatePurposes,
}: AppsScreenProps) {
  const [editingPkg, setEditingPkg] = useState<string | null>(null);
  const [newPurpose, setNewPurpose] = useState('');

  const controlled = apps.filter((a) => !a.isAllowListed);
  const allowListed = apps.filter((a) => a.isAllowListed);

  return (
    <div className="space-y-5 px-4 py-4">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-[#171917]">Apps</h2>
        <p className="mt-0.5 text-xs text-[#585D59]">
          Choose apps, persona level, daily budget, and purposes.
        </p>
      </div>

      <div className="divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
        {controlled.map((app) => {
          const isEditing = editingPkg === app.packageName;
          return (
            <div key={app.packageName} className="p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#171917]">{app.label}</div>
                  <div className="text-[11px] text-[#585D59] tabular-nums">
                    {app.usedTodayMinutes}m{app.dailyBudgetMinutes ? ` / ${app.dailyBudgetMinutes}m` : ''} today · {app.purposes.length} purposes
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={app.enabled}
                  aria-label={`Control ${app.label}`}
                  onClick={() => onToggleApp(app.packageName)}
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                    app.enabled ? 'bg-[#235347]' : 'bg-[#C8CCC4]'
                  }`}
                >
                  <span
                    className={`block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      app.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>

              {app.enabled && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg bg-[#EEEEEA] p-0.5">
                      {[Persona.SENPAI, Persona.SENSEI, Persona.SHIFU].map((p) => {
                        const active = app.persona === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => onChangePersona(app.packageName, p)}
                            className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                              active
                                ? 'bg-white text-[#171917] shadow-xs'
                                : 'text-[#585D59] hover:text-[#171917]'
                            }`}
                          >
                            {PERSONA_LABELS[p].name}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPkg(isEditing ? null : app.packageName);
                        setNewPurpose('');
                      }}
                      className="text-[11px] font-medium text-[#235347] hover:underline whitespace-nowrap"
                    >
                      {isEditing ? 'Done' : 'Edit purposes'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#585D59]">Daily budget</span>
                    <div className="flex flex-wrap gap-1">
                      {([null, 15, 20, 30, 45, 60] as Array<number | null>).map((b) => {
                        const active = app.dailyBudgetMinutes === b;
                        return (
                          <button
                            key={String(b)}
                            type="button"
                            onClick={() => onChangeBudget(app.packageName, b)}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums transition-colors ${
                              active
                                ? 'bg-[#235347] text-white'
                                : 'bg-[#F6F6F3] text-[#585D59] hover:text-[#171917]'
                            }`}
                          >
                            {b === null ? 'Off' : `${b}m`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="space-y-2 border-t border-[#EEEEEA] pt-2.5">
                      {app.purposes.map((purpose) => (
                        <div
                          key={purpose}
                          className="flex items-center justify-between text-xs text-[#171917]"
                        >
                          <span>{purpose}</span>
                          {app.purposes.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove purpose ${purpose}`}
                              onClick={() =>
                                onUpdatePurposes(
                                  app.packageName,
                                  app.purposes.filter((x) => x !== purpose),
                                )
                              }
                              className="p-1 text-[#585D59] hover:text-[#A62E2E]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newPurpose}
                          onChange={(e) => setNewPurpose(e.target.value)}
                          placeholder="Add purpose..."
                          aria-label={`New purpose for ${app.label}`}
                          className="min-w-0 flex-1 rounded-md border border-[#E2E4DF] bg-[#F6F6F3] px-2.5 py-1.5 text-xs focus:border-[#235347] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = newPurpose.trim();
                            if (trimmed && !app.purposes.includes(trimmed)) {
                              onUpdatePurposes(app.packageName, [...app.purposes, trimmed]);
                              setNewPurpose('');
                            }
                          }}
                          className="inline-flex items-center justify-center rounded-md bg-[#235347] px-2.5 py-1.5 text-white hover:bg-[#1B4238]"
                          aria-label="Add purpose"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#585D59]">
          <Lock className="h-3.5 w-3.5" />
          <span>Fixed safety allow list (never blocked)</span>
        </div>
        <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-[#FAFAF8]">
          {allowListed.map((app) => (
            <div key={app.packageName} className="px-3.5 py-2.5">
              <div className="text-xs font-medium text-[#171917]">{app.label}</div>
              <div className="text-[11px] text-[#585D59]">
                {getAllowListReason(app.packageName)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface HealthScreenProps {
  permissions: PermissionItem[];
  monitoringEnabled: boolean;
  onTogglePermission: (id: PermissionItem['id']) => void;
  onResumeMonitoring: () => void;
}

export function PhoneHealthScreen({
  permissions,
  monitoringEnabled,
  onTogglePermission,
  onResumeMonitoring,
}: HealthScreenProps) {
  const missingRequired = permissions.filter((p) => !p.optional && !p.granted);

  return (
    <div className="space-y-4 px-4 py-4">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-[#171917]">Health check</h2>
        <p className="mt-0.5 text-xs text-[#585D59]">
          Tap Fix on any missing permission to simulate granting it.
        </p>
      </div>

      {(missingRequired.length > 0 || !monitoringEnabled) && (
        <div className="rounded-xl border border-[#E7C9C9] bg-[#F9EBEB] p-3 text-xs text-[#7B2020]">
          <div className="font-semibold">
            {!monitoringEnabled
              ? 'Monitoring stopped'
              : `${missingRequired.length} required check${missingRequired.length === 1 ? '' : 's'} need attention`}
          </div>
          {!monitoringEnabled && (
            <button
              type="button"
              onClick={onResumeMonitoring}
              className="mt-1.5 font-semibold underline underline-offset-2"
            >
              Start monitoring service
            </button>
          )}
        </div>
      )}

      <div className="divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
        {permissions.map((perm) => (
          <div key={perm.id} className="flex items-start justify-between gap-3 p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#171917]">
                {perm.title}
                {perm.optional ? ' (optional)' : ''}
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[#585D59]">
                {perm.granted ? 'Granted and healthy' : perm.settingsLocation}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onTogglePermission(perm.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                perm.granted
                  ? 'border border-[#E2E4DF] bg-white text-[#585D59] hover:text-[#171917]'
                  : 'bg-[#235347] text-white hover:bg-[#1B4238]'
              }`}
            >
              {perm.granted ? 'Revoke' : 'Fix'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PhoneComingLaterScreen({ tab }: { tab: 'Tasks' | 'History' | 'Settings' }) {
  const detail: Record<typeof tab, { phase: string; note: string }> = {
    Tasks: {
      phase: 'Phase 3',
      note: 'Tasks, deadlines shown on the check-in screen, Calendar read permission, exact alarms, and focus times arrive in Phase 3.',
    },
    History: {
      phase: 'Phase 2',
      note: 'Screen time charts, 90-day session history, daily app budgets, and Shifu strict cooldown logs arrive in Phase 2.',
    },
    Settings: {
      phase: 'Phase 2+',
      note: 'Full backup export file, daily budget defaults, and persona preferences arrive in Phase 2. You can always switch monitoring off in Today.',
    },
  };

  return (
    <div className="flex h-full flex-col justify-center px-6 py-10 text-center">
      <div className="text-xs font-medium text-[#235347]">{detail[tab].phase}</div>
      <h2 className="mt-1.5 text-xl font-semibold text-[#171917]">{tab}</h2>
      <p className="mt-2 text-xs font-medium text-[#171917]">Coming later</p>
      <p className="mt-2 text-xs leading-relaxed text-[#585D59]">{detail[tab].note}</p>
    </div>
  );
}

interface OnboardingScreenProps {
  permissions: PermissionItem[];
  onGrantAndAdvance: (id: PermissionItem['id']) => void;
  onSkip: () => void;
  onFinish: () => void;
}

export function PhoneOnboardingScreen({
  permissions,
  onGrantAndAdvance,
  onSkip,
  onFinish,
}: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const current = permissions[step];

  if (!current) {
    return (
      <div className="flex h-full flex-col justify-between bg-[#F6F6F3] px-5 py-8">
        <div className="my-auto text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F0ED] text-[#235347]">
            <Check className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-[#171917]">Dojo is ready</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#585D59]">
            You can check permissions, pause monitoring, or uninstall Dojo anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={onFinish}
          className="min-h-[44px] w-full rounded-xl bg-[#235347] text-sm font-medium text-white hover:bg-[#1B4238]"
        >
          Open Dojo
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between bg-[#F6F6F3] px-5 py-6">
      <div>
        <div className="flex items-center justify-between text-xs text-[#585D59] tabular-nums">
          <span>
            Permission {step + 1} of {permissions.length}
          </span>
          <span>{current.optional ? 'Optional' : 'Required'}</span>
        </div>
        <div className="mt-2 h-1 w-full rounded-full bg-[#E2E4DF]">
          <div
            className="h-1 rounded-full bg-[#235347] transition-all"
            style={{ width: `${((step + 1) / permissions.length) * 100}%` }}
          />
        </div>

        <h2 className="mt-6 text-[22px] font-semibold tracking-tight text-[#171917]">
          {current.title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#585D59]">{current.plainExplanation}</p>
        <p className="mt-4 text-xs text-[#585D59]">
          Location: <span className="text-[#171917]">{current.settingsLocation}</span>
        </p>
      </div>

      <div className="space-y-2.5 pt-6">
        <button
          type="button"
          onClick={() => {
            onGrantAndAdvance(current.id);
            setStep((s) => s + 1);
          }}
          className="min-h-[44px] w-full rounded-xl bg-[#235347] text-sm font-medium text-white hover:bg-[#1B4238]"
        >
          {current.granted ? 'Continue' : `Grant ${current.title}`}
        </button>
        <button
          type="button"
          onClick={() => {
            onSkip();
            setStep((s) => s + 1);
          }}
          className="min-h-[40px] w-full rounded-xl text-xs font-medium text-[#585D59] hover:text-[#171917]"
        >
          {current.optional ? 'Skip for now' : 'Decide later'}
        </button>
      </div>
    </div>
  );
}
