import { useEffect, useState } from 'react';
import {
  Activity,
  CalendarClock,
  CheckSquare,
  History,
  LayoutGrid,
  Settings,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { getAllowListReason } from '../domain/allowList';
import { buildExportBundle, triggerJsonFileDownload } from '../domain/dataExport';
import {
  createSeedCalendarEvents,
  createSeedDailyScreenTime,
  createSeedSessionHistory,
  createSeedTasks,
  DEFAULT_APPS,
  DEFAULT_FOCUS_BLOCKS,
  DEFAULT_PERMISSIONS,
} from '../domain/defaultData';
import { formatDurationMs, PERSONA_LABELS } from '../domain/personaCopy';
import {
  advanceRepeatingTask,
  getActiveFocusBlock,
  getNextDueTask,
  resolveEffectivePersona,
} from '../domain/phase3Planner';
import {
  createIdleSession,
  deserializeSession,
  reduceSession,
  serializeSession,
} from '../domain/sessionStateMachine';
import {
  CalendarEventItem,
  DailyScreenTimeRecord,
  DojoExportBundle,
  EmergencyUnlockRecord,
  FocusBlock,
  ManagedAppConfig,
  PermissionItem,
  Persona,
  SessionEffect,
  SessionEvent,
  SessionHistoryRecord,
  SessionSnapshot,
  SessionState,
  TaskItem,
  TransitionLogEntry,
} from '../domain/types';
import { toDateKey } from '../domain/usageEventsCalculator';
import { CheckInOverlay } from './CheckInOverlay';
import {
  PhoneAppsScreen,
  PhoneHealthScreen,
  PhoneOnboardingScreen,
  PhoneTodayScreen,
  type PhoneTab,
} from './PhoneAppScreens';
import { PhoneHistoryScreen } from './PhoneHistoryScreen';
import { PhoneSettingsScreen } from './PhoneSettingsScreen';
import { PhoneTasksScreen } from './PhoneTasksScreen';
import { ShifuCooldownOverlay } from './ShifuCooldownOverlay';
import { TimeUpOverlay } from './TimeUpOverlay';

const SESSION_KEY = 'dojo_phase2_session_v1';
const APPS_KEY = 'dojo_phase2_apps_v1';
const PERMS_KEY = 'dojo_phase2_perms_v1';
const DAILY_KEY = 'dojo_phase2_daily_v1';
const HISTORY_KEY = 'dojo_phase2_history_v1';
const UNLOCKS_KEY = 'dojo_phase2_unlocks_v1';
const TASKS_KEY = 'dojo_phase3_tasks_v1';
const FOCUS_KEY = 'dojo_phase3_focus_v1';

const STATE_FLOW: SessionState[] = [
  SessionState.IDLE,
  SessionState.ASKING,
  SessionState.ACTIVE,
  SessionState.WARNING,
  SessionState.EXPIRED,
  SessionState.COOLDOWN,
];

export function SimulatorView() {
  const [simClockMs, setSimClockMs] = useState<number>(() => Date.now());

  const [apps, setApps] = useState<ManagedAppConfig[]>(() => {
    try {
      const raw = localStorage.getItem(APPS_KEY);
      return raw ? (JSON.parse(raw) as ManagedAppConfig[]) : DEFAULT_APPS;
    } catch {
      return DEFAULT_APPS;
    }
  });

  const [permissions, setPermissions] = useState<PermissionItem[]>(() => {
    try {
      const raw = localStorage.getItem(PERMS_KEY);
      if (!raw) return DEFAULT_PERMISSIONS;
      const saved = JSON.parse(raw) as PermissionItem[];
      const byId = new Map(saved.map((p) => [p.id, p]));
      return DEFAULT_PERMISSIONS.map((def) => {
        const prev = byId.get(def.id);
        return prev ? { ...def, granted: prev.granted } : def;
      });
    } catch {
      return DEFAULT_PERMISSIONS;
    }
  });

  const [dailyScreenTime, setDailyScreenTime] = useState<DailyScreenTimeRecord[]>(() => {
    try {
      const raw = localStorage.getItem(DAILY_KEY);
      return raw ? (JSON.parse(raw) as DailyScreenTimeRecord[]) : createSeedDailyScreenTime(Date.now());
    } catch {
      return createSeedDailyScreenTime(Date.now());
    }
  });

  const [sessionHistory, setSessionHistory] = useState<SessionHistoryRecord[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as SessionHistoryRecord[]) : createSeedSessionHistory(Date.now());
    } catch {
      return createSeedSessionHistory(Date.now());
    }
  });

  const [emergencyUnlocks, setEmergencyUnlocks] = useState<EmergencyUnlockRecord[]>(() => {
    try {
      const raw = localStorage.getItem(UNLOCKS_KEY);
      return raw ? (JSON.parse(raw) as EmergencyUnlockRecord[]) : [];
    } catch {
      return [];
    }
  });

  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const raw = localStorage.getItem(TASKS_KEY);
      return raw ? (JSON.parse(raw) as TaskItem[]) : createSeedTasks(Date.now());
    } catch {
      return createSeedTasks(Date.now());
    }
  });

  const [focusBlocks, setFocusBlocks] = useState<FocusBlock[]>(() => {
    try {
      const raw = localStorage.getItem(FOCUS_KEY);
      return raw ? (JSON.parse(raw) as FocusBlock[]) : DEFAULT_FOCUS_BLOCKS;
    } catch {
      return DEFAULT_FOCUS_BLOCKS;
    }
  });

  const [calendarEvents] = useState<CalendarEventItem[]>(() => createSeedCalendarEvents(Date.now()));

  const [monitoringEnabled, setMonitoringEnabled] = useState(true);
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('Today');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [foregroundPkg, setForegroundPkg] = useState<string>('dev.dojo.app');
  const [screenOff, setScreenOff] = useState(false);

  const [session, setSession] = useState<SessionSnapshot>(() => {
    try {
      return deserializeSession(localStorage.getItem(SESSION_KEY));
    } catch {
      return createIdleSession(Date.now());
    }
  });

  const [activeBanner, setActiveBanner] = useState<{
    message: string;
    tone: 'warning' | 'gentle' | 'info';
  } | null>(null);
  const [notificationToast, setNotificationToast] = useState<{ title: string; body: string } | null>(
    null,
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [logs, setLogs] = useState<TransitionLogEntry[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(SESSION_KEY, serializeSession(session));
    } catch {
      // ignore
    }
  }, [session]);

  useEffect(() => {
    try {
      localStorage.setItem(APPS_KEY, JSON.stringify(apps));
      localStorage.setItem(PERMS_KEY, JSON.stringify(permissions));
      localStorage.setItem(DAILY_KEY, JSON.stringify(dailyScreenTime));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(sessionHistory));
      localStorage.setItem(UNLOCKS_KEY, JSON.stringify(emergencyUnlocks));
      localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
      localStorage.setItem(FOCUS_KEY, JSON.stringify(focusBlocks));
    } catch {
      // ignore
    }
  }, [apps, permissions, dailyScreenTime, sessionHistory, emergencyUnlocks, tasks, focusBlocks]);

  // Tick simulated clock once per second only while screen is on and timed
  useEffect(() => {
    if (screenOff) return;
    if (
      session.state !== SessionState.ACTIVE &&
      session.state !== SessionState.WARNING &&
      session.state !== SessionState.COOLDOWN
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setSimClockMs((prev) => prev + 1000);
    }, 1000);
    return () => window.clearInterval(id);
  }, [screenOff, session.state]);

  // Auto-fire single timer boundary
  useEffect(() => {
    if (screenOff) return;
    if (session.state === SessionState.ACTIVE && session.warningAtMs && simClockMs >= session.warningAtMs) {
      dispatchEvent({ type: 'TIMER_FIRED', nowMs: simClockMs });
    } else if (
      (session.state === SessionState.ACTIVE || session.state === SessionState.WARNING) &&
      session.expiresAtMs &&
      simClockMs >= session.expiresAtMs
    ) {
      dispatchEvent({ type: 'TIMER_FIRED', nowMs: simClockMs });
    } else if (
      session.state === SessionState.COOLDOWN &&
      session.cooldownUntilMs &&
      simClockMs >= session.cooldownUntilMs
    ) {
      dispatchEvent({ type: 'TIMER_FIRED', nowMs: simClockMs });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simClockMs, screenOff, session.state, session.warningAtMs, session.expiresAtMs, session.cooldownUntilMs]);

  const missingRequiredCount = permissions.filter((p) => !p.optional && !p.granted).length;
  const calendarGranted = permissions.find((p) => p.id === 'read_calendar')?.granted ?? false;
  const visibleCalendarEvents = calendarGranted ? calendarEvents : [];
  const activeFocus = getActiveFocusBlock(focusBlocks, visibleCalendarEvents, simClockMs);
  const nextDueTask = getNextDueTask(tasks);
  const nextDeadlineLabel = nextDueTask
    ? `Next: ${nextDueTask.title} (${new Date(nextDueTask.deadlineMs).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })})`
    : 'No open task deadlines';
  const effectiveMonitoring = monitoringEnabled && missingRequiredCount === 0;
  const todayKey = toDateKey(simClockMs);
  const unlocksToday = emergencyUnlocks.filter((u) => u.dateKey === todayKey).length;

  const applyEffects = (effects: SessionEffect[]) => {
    for (const effect of effects) {
      switch (effect.type) {
        case 'SHOW_WARNING_BANNER':
          setActiveBanner({ message: effect.message, tone: 'warning' });
          break;
        case 'SHOW_GENTLE_EXPIRY':
          setActiveBanner({ message: effect.message, tone: 'gentle' });
          break;
        case 'POST_NOTIFICATION':
          setNotificationToast({ title: effect.title, body: effect.body });
          break;
        case 'GO_HOME':
          setForegroundPkg('dev.dojo.app');
          break;
        case 'VALIDATION_ERROR':
          setValidationError(effect.message);
          break;
        case 'RECORD_USAGE': {
          const addedMins = Math.max(1, Math.round(effect.durationMs / 60_000));
          const dKey = toDateKey(effect.endedAtMs);
          setApps((prev) =>
            prev.map((a) =>
              a.packageName === effect.packageName
                ? { ...a, usedTodayMinutes: a.usedTodayMinutes + addedMins }
                : a,
            ),
          );
          setDailyScreenTime((prev) => {
            const idx = prev.findIndex(
              (r) => r.dateKey === dKey && r.packageName === effect.packageName,
            );
            if (idx >= 0) {
              return prev.map((r, i) =>
                i === idx
                  ? {
                      ...r,
                      durationMs: r.durationMs + effect.durationMs,
                      sessionsCount: r.sessionsCount + 1,
                    }
                  : r,
              );
            }
            return [
              ...prev,
              {
                dateKey: dKey,
                packageName: effect.packageName,
                durationMs: effect.durationMs,
                sessionsCount: 1,
              },
            ];
          });
          setSessionHistory((prev) => [
            {
              id: `sess-${effect.endedAtMs}-${Math.random().toString(36).slice(2, 6)}`,
              dateKey: dKey,
              packageName: effect.packageName,
              appLabel: effect.appLabel,
              persona: effect.persona,
              purpose: effect.purpose ?? 'Unspecified',
              plannedMinutes: effect.plannedMinutes,
              actualMinutes: addedMins,
              outcome: effect.outcome,
              extensionMinutes: effect.extensionMinutes,
              extensionReason: effect.extensionReason,
              startedAtMs: effect.startedAtMs,
              endedAtMs: effect.endedAtMs,
            },
            ...prev,
          ]);
          break;
        }
        case 'RECORD_EMERGENCY_UNLOCK': {
          setEmergencyUnlocks((prev) => [
            {
              id: `unlock-${effect.atMs}`,
              dateKey: toDateKey(effect.atMs),
              packageName: effect.packageName,
              appLabel: effect.appLabel,
              sentence: effect.sentence,
              unlockedAtMs: effect.atMs,
            },
            ...prev,
          ]);
          setActiveBanner({
            message: `Emergency unlock logged for ${effect.appLabel}.`,
            tone: 'info',
          });
          break;
        }
        case 'FAIL_OPEN':
          setActiveBanner({ message: `Fail-open: ${effect.reason}`, tone: 'info' });
          break;
        default:
          break;
      }
    }
  };

  const dispatchEvent = (event: SessionEvent) => {
    setValidationError(null);
    const result = reduceSession(session, event);
    const entry: TransitionLogEntry = {
      id: `${event.nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      timestampMs: event.nowMs,
      eventType: event.type,
      fromState: session.state,
      toState: result.snapshot.state,
      note:
        result.effects.map((e) => e.type).filter((t) => t !== 'NONE').join(', ') || 'No effect',
    };
    setSession(result.snapshot);
    setLogs((prev) => [entry, ...prev].slice(0, 8));
    applyEffects(result.effects);
  };

  const [escalatedFocusLabel, setEscalatedFocusLabel] = useState<string | null>(null);

  const launchApp = (pkg: string) => {
    setScreenOff(false);
    setShowOnboarding(false);
    setActiveBanner(null);
    setNotificationToast(null);
    setForegroundPkg(pkg);

    const now = simClockMs;
    const baseConfig = apps.find((a) => a.packageName === pkg) ?? null;
    if (!baseConfig) {
      setEscalatedFocusLabel(null);
      dispatchEvent({
        type: 'APP_FOREGROUNDED',
        packageName: pkg,
        appConfig: null,
        nowMs: now,
        monitoringEnabled: effectiveMonitoring,
      });
      return;
    }

    const resolved = resolveEffectivePersona(
      baseConfig,
      focusBlocks,
      visibleCalendarEvents,
      now,
    );
    setEscalatedFocusLabel(resolved.escalatedByFocus?.label ?? null);
    const effectiveConfig: ManagedAppConfig = {
      ...baseConfig,
      persona: resolved.persona,
    };

    dispatchEvent({
      type: 'APP_FOREGROUNDED',
      packageName: pkg,
      appConfig: effectiveConfig,
      nowMs: now,
      monitoringEnabled: effectiveMonitoring,
    });
  };

  const simulateLeaveAndReturn = (awaySeconds: number) => {
    if (!session.packageName) return;
    const pkg = session.packageName;
    const leaveAt = simClockMs;
    const returnAt = simClockMs + awaySeconds * 1000;
    const config = apps.find((a) => a.packageName === pkg) ?? null;

    const r1 = reduceSession(session, { type: 'APP_BACKGROUNDED', packageName: pkg, nowMs: leaveAt });
    const r2 = reduceSession(r1.snapshot, {
      type: 'APP_FOREGROUNDED',
      packageName: pkg,
      appConfig: config,
      nowMs: returnAt,
      monitoringEnabled: effectiveMonitoring,
    });

    setSimClockMs(returnAt);
    setSession(r2.snapshot);
    setForegroundPkg(pkg);
    setLogs((prev) =>
      [
        {
          id: `away-${returnAt}`,
          timestampMs: returnAt,
          eventType: `LEAVE_${awaySeconds}S_RETURN`,
          fromState: session.state,
          toState: r2.snapshot.state,
          note: awaySeconds < 30 ? 'Grace period kept session active' : 'Grace exceeded — re-asking',
        },
        ...prev,
      ].slice(0, 8),
    );
    applyEffects(r2.effects);
  };

  const jumpToWarning = () => {
    if (!session.expiresAtMs || session.state !== SessionState.ACTIVE) return;
    const warnAt = session.expiresAtMs - 60_000;
    setSimClockMs(warnAt);
    dispatchEvent({ type: 'TIMER_FIRED', nowMs: warnAt });
  };

  const expireNow = () => {
    if (session.state === SessionState.COOLDOWN && session.cooldownUntilMs) {
      const end = session.cooldownUntilMs;
      setSimClockMs(end);
      dispatchEvent({ type: 'TIMER_FIRED', nowMs: end });
      return;
    }
    if (!session.expiresAtMs) return;
    const exp = session.expiresAtMs;
    setSimClockMs(exp);
    dispatchEvent({ type: 'TIMER_FIRED', nowMs: exp });
  };

  const simulateReboot = () => {
    const raw = serializeSession(session);
    const reloaded = deserializeSession(raw);
    const now = simClockMs + 5_000;
    setSimClockMs(now);
    const res = reduceSession(reloaded, {
      type: 'RESUME_AFTER_RESTART',
      foregroundPackage: foregroundPkg,
      nowMs: now,
    });
    setSession(res.snapshot);
    setLogs((prev) =>
      [
        {
          id: `reboot-${now}`,
          timestampMs: now,
          eventType: 'REBOOT_RESUME',
          fromState: reloaded.state,
          toState: res.snapshot.state,
          note: 'Restored persisted session / cooldown',
        },
        ...prev,
      ].slice(0, 8),
    );
    setActiveBanner({ message: 'Reboot simulated: persisted state restored.', tone: 'info' });
    applyEffects(res.effects);
  };

  const toggleScreenOff = () => {
    const nextOff = !screenOff;
    setScreenOff(nextOff);
    if (nextOff) {
      dispatchEvent({ type: 'SCREEN_OFF', nowMs: simClockMs });
    } else if (foregroundPkg !== 'dev.dojo.app') {
      launchApp(foregroundPkg);
    }
  };

  const handleExportJson = () => {
    const bundle = buildExportBundle({
      nowMs: simClockMs,
      managedApps: apps,
      dailyScreenTime,
      sessionHistory,
      emergencyUnlocks,
      monitoringEnabled,
      tasks,
      focusBlocks,
    });
    triggerJsonFileDownload(bundle);
  };

  const handleImportBundle = (bundle: DojoExportBundle) => {
    setApps(bundle.managedApps);
    setDailyScreenTime(bundle.dailyScreenTime);
    setSessionHistory(bundle.sessionHistory);
    setEmergencyUnlocks(bundle.emergencyUnlocks);
    setMonitoringEnabled(bundle.monitoringEnabled);
    if (bundle.tasks) setTasks(bundle.tasks);
    if (bundle.focusBlocks) setFocusBlocks(bundle.focusBlocks);
  };

  const handleAddTask = (draft: Omit<TaskItem, 'id' | 'completed'>) => {
    const newTask: TaskItem = {
      ...draft,
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      completed: false,
    };
    setTasks((prev) => [...prev, newTask]);
  };

  const handleCompleteTask = (taskId: string) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? advanceRepeatingTask(t) : t)));
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleUpdateFocusBlock = (updated: FocusBlock) => {
    setFocusBlocks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  };

  const setSimTimeOfDay = (hour: number, minute: number) => {
    const d = new Date(simClockMs);
    d.setHours(hour, minute, 0, 0);
    setSimClockMs(d.getTime());
    setActiveBanner({
      message: `Clock set to ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} to test Focus escalation.`,
      tone: 'info',
    });
  };

  const currentForegroundApp = apps.find((a) => a.packageName === foregroundPkg) ?? null;
  const remainingMs =
    session.expiresAtMs !== null ? Math.max(0, session.expiresAtMs - simClockMs) : 0;
  const cooldownRemainingMs =
    session.cooldownUntilMs !== null ? Math.max(0, session.cooldownUntilMs - simClockMs) : 0;

  const isOverlayShowingCheckIn =
    !screenOff && session.state === SessionState.ASKING && currentForegroundApp !== null;
  const isOverlayShowingFirmExpiry =
    !screenOff && session.state === SessionState.EXPIRED && session.persona === Persona.SENSEI;
  const isOverlayShowingShifuCooldown =
    !screenOff && session.state === SessionState.COOLDOWN;

  return (
    <div className="space-y-4">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171917] sm:text-[28px]">
          Interactive Pixel simulator
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-[#585D59]">
          Open any enabled app to see the gatekeeping check-in popup with your real next task deadline. Phase 3 adds
          Tasks, read-only Calendar timeline with free gaps, morning/evening plans, and Focus times that escalate apps to Shifu.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_minmax(0,1fr)] items-start">
        {/* Left: Google Pixel Frame */}
        <div className="mx-auto w-full max-w-[380px]">
          <div className="overflow-hidden rounded-[34px] border-[7px] border-[#1D1F1D] bg-[#F6F6F3] shadow-lg">
            {/* Pixel Status Bar */}
            <div className="flex h-8 items-center justify-between bg-[#F6F6F3] px-5 text-[11px] font-medium text-[#171917] tabular-nums">
              <span>{new Date(simClockMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
              <span className="h-3 w-3 rounded-full bg-[#1D1F1D]" aria-hidden="true" />
              <span>{screenOff ? 'Off' : 'Offline'}</span>
            </div>

            {/* Simulated Screen Viewport */}
            <div className="relative h-[560px] flex flex-col overflow-hidden bg-[#F6F6F3]">
              {screenOff ? (
                <div className="flex h-full flex-col items-center justify-center bg-[#121412] px-6 text-center text-white">
                  <Smartphone className="h-8 w-8 text-[#6E746F]" />
                  <p className="mt-4 text-sm font-medium">Screen is off</p>
                  <p className="mt-1.5 text-xs text-[#9EA49F]">
                    Monitoring service sleeps with zero polling or wake locks.
                  </p>
                  <button
                    type="button"
                    onClick={toggleScreenOff}
                    className="mt-6 rounded-xl bg-white px-4 py-2 text-xs font-medium text-[#171917]"
                  >
                    Unlock Pixel
                  </button>
                </div>
              ) : showOnboarding ? (
                <PhoneOnboardingScreen
                  permissions={permissions}
                  onGrantAndAdvance={(id) =>
                    setPermissions((prev) =>
                      prev.map((p) => (p.id === id ? { ...p, granted: true } : p)),
                    )
                  }
                  onSkip={() => undefined}
                  onFinish={() => setShowOnboarding(false)}
                />
              ) : isOverlayShowingCheckIn && currentForegroundApp ? (
                <CheckInOverlay
                  app={currentForegroundApp}
                  persona={session.persona ?? currentForegroundApp.persona}
                  nextDeadlineLabel={nextDeadlineLabel}
                  escalatedByFocusLabel={escalatedFocusLabel}
                  onStart={(purpose, mins) => {
                    dispatchEvent({
                      type: 'SUBMIT_CHECK_IN',
                      purpose,
                      durationMinutes: mins,
                      nowMs: simClockMs,
                    });
                  }}
                  onNeverMind={() => {
                    dispatchEvent({ type: 'NEVER_MIND', nowMs: simClockMs });
                    setPhoneTab('Today');
                  }}
                />
              ) : isOverlayShowingShifuCooldown ? (
                <ShifuCooldownOverlay
                  appLabel={session.appLabel ?? 'App'}
                  remainingMs={cooldownRemainingMs}
                  unlocksUsedToday={unlocksToday}
                  validationError={validationError}
                  onGoHome={() => {
                    dispatchEvent({ type: 'RETURN_HOME_CONFIRMED', nowMs: simClockMs });
                    setPhoneTab('Today');
                  }}
                  onEmergencyUnlock={(sentence, countdownCompleted) => {
                    dispatchEvent({
                      type: 'EMERGENCY_UNLOCK',
                      sentence,
                      countdownCompleted,
                      unlocksToday,
                      nowMs: simClockMs,
                    });
                  }}
                />
              ) : isOverlayShowingFirmExpiry ? (
                <TimeUpOverlay
                  message={`Sensei says time's up. ${session.allocatedMinutes ?? 0} minutes on ${session.appLabel ?? 'app'}—back to your day.`}
                  persona={Persona.SENSEI}
                  canExtend={!session.extensionUsed}
                  validationError={validationError}
                  onExtend={(mins, reason) => {
                    dispatchEvent({
                      type: 'REQUEST_EXTENSION',
                      additionalMinutes: mins,
                      reason,
                      nowMs: simClockMs,
                    });
                  }}
                  onGoHome={() => {
                    dispatchEvent({ type: 'RETURN_HOME_CONFIRMED', nowMs: simClockMs });
                    setPhoneTab('Today');
                  }}
                />
              ) : foregroundPkg !== 'dev.dojo.app' && currentForegroundApp ? (
                <div className="flex h-full flex-col bg-white">
                  {activeBanner && (
                    <div
                      className={`flex items-start justify-between gap-2 px-4 py-3 text-xs ${
                        activeBanner.tone === 'warning'
                          ? 'bg-[#FAF1E2] text-[#7A4A04]'
                          : activeBanner.tone === 'gentle'
                            ? 'bg-[#E8F0ED] text-[#173A31]'
                            : 'bg-[#EEEEEA] text-[#171917]'
                      }`}
                    >
                      <span>{activeBanner.message}</span>
                      <button
                        type="button"
                        onClick={() => setActiveBanner(null)}
                        className="font-semibold underline shrink-0"
                      >
                        OK
                      </button>
                    </div>
                  )}

                  {notificationToast && (
                    <div className="mx-3 mt-2 rounded-xl border border-[#E2E4DF] bg-[#F6F6F3] px-3.5 py-2.5 text-xs">
                      <div className="font-semibold text-[#171917]">{notificationToast.title}</div>
                      <div className="mt-0.5 text-[#585D59]">{notificationToast.body}</div>
                    </div>
                  )}

                  <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                    <div className="text-xs font-medium text-[#585D59]">
                      {currentForegroundApp.isAllowListed ? 'Protected app' : 'Simulated app in front'}
                    </div>
                    <h3 className="mt-1.5 text-2xl font-semibold text-[#171917]">
                      {currentForegroundApp.label}
                    </h3>
                    {currentForegroundApp.isAllowListed ? (
                      <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-[#585D59]">
                        {getAllowListReason(currentForegroundApp.packageName)} Zero overlay is ever shown here.
                      </p>
                    ) : (session.state === SessionState.ACTIVE ||
                        session.state === SessionState.WARNING) &&
                      session.packageName === currentForegroundApp.packageName ? (
                      <div className="mt-5 space-y-1">
                        <div className="font-mono text-3xl font-medium text-[#235347] tabular-nums">
                          {formatDurationMs(remainingMs)}
                        </div>
                        <div className="text-xs text-[#585D59]">
                          {PERSONA_LABELS[session.persona ?? Persona.SENSEI].name} · {session.purpose}
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-[#585D59]">
                        {!effectiveMonitoring
                          ? 'Monitoring is off or missing permissions, so Dojo lets this app open.'
                          : session.state === SessionState.EXPIRED && session.persona === Persona.SENPAI
                            ? 'Senpai nudged you gently without closing the app.'
                            : 'This app is currently uncontrolled.'}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setForegroundPkg('dev.dojo.app');
                        setActiveBanner(null);
                        setPhoneTab('Today');
                      }}
                      className="mt-8 rounded-xl border border-[#D4D7D1] bg-white px-4 py-2 text-xs font-medium text-[#171917] hover:bg-[#F6F6F3]"
                    >
                      Back to Dojo
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-[#E2E4DF] bg-[#F6F6F3] px-4 py-2.5">
                    <span className="font-[var(--font-display)] text-base font-semibold tracking-tight text-[#171917]">
                      Dojo
                    </span>
                    <button
                      type="button"
                      onClick={() => setPhoneTab('Settings')}
                      aria-label="Open Settings"
                      className={`rounded-lg p-1.5 transition-colors ${
                        phoneTab === 'Settings'
                          ? 'bg-[#E8F0ED] text-[#235347]'
                          : 'text-[#585D59] hover:text-[#171917]'
                      }`}
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto dojo-scroll">
                    {phoneTab === 'Today' && (
                      <PhoneTodayScreen
                        monitoringEnabled={monitoringEnabled}
                        onToggleMonitoring={setMonitoringEnabled}
                        missingRequiredCount={missingRequiredCount}
                        session={session}
                        controlledApps={apps.filter((a) => a.enabled && !a.isAllowListed)}
                        tasks={tasks}
                        calendarEvents={calendarEvents}
                        activeFocus={activeFocus}
                        sessionHistory={sessionHistory}
                        nowMs={simClockMs}
                        calendarGranted={calendarGranted}
                        onGoHealth={() => setPhoneTab('Health')}
                        onGoTasks={() => setPhoneTab('Tasks')}
                        onCompleteTask={handleCompleteTask}
                        onLaunchApp={launchApp}
                      />
                    )}
                    {phoneTab === 'Apps' && (
                      <PhoneAppsScreen
                        apps={apps}
                        onToggleApp={(pkg) =>
                          setApps((prev) =>
                            prev.map((a) =>
                              a.packageName === pkg && !a.isAllowListed
                                ? { ...a, enabled: !a.enabled }
                                : a,
                            ),
                          )
                        }
                        onChangePersona={(pkg, persona) =>
                          setApps((prev) =>
                            prev.map((a) => (a.packageName === pkg ? { ...a, persona } : a)),
                          )
                        }
                        onChangeBudget={(pkg, dailyBudgetMinutes) =>
                          setApps((prev) =>
                            prev.map((a) =>
                              a.packageName === pkg ? { ...a, dailyBudgetMinutes } : a,
                            ),
                          )
                        }
                        onUpdatePurposes={(pkg, purposes) =>
                          setApps((prev) =>
                            prev.map((a) => (a.packageName === pkg ? { ...a, purposes } : a)),
                          )
                        }
                      />
                    )}
                    {phoneTab === 'History' && (
                      <PhoneHistoryScreen
                        apps={apps}
                        dailyScreenTime={dailyScreenTime}
                        sessionHistory={sessionHistory}
                        emergencyUnlocks={emergencyUnlocks}
                        nowMs={simClockMs}
                      />
                    )}
                    {phoneTab === 'Settings' && (
                      <PhoneSettingsScreen
                        onExportJson={handleExportJson}
                        onImportBundle={handleImportBundle}
                        counts={{
                          apps: apps.length,
                          dailyRows: dailyScreenTime.length,
                          sessions: sessionHistory.length,
                          unlocks: emergencyUnlocks.length,
                          tasks: tasks.length,
                          focusBlocks: focusBlocks.length,
                        }}
                      />
                    )}
                    {phoneTab === 'Health' && (
                      <PhoneHealthScreen
                        permissions={permissions}
                        monitoringEnabled={monitoringEnabled}
                        onTogglePermission={(id) =>
                          setPermissions((prev) =>
                            prev.map((p) => (p.id === id ? { ...p, granted: !p.granted } : p)),
                          )
                        }
                        onResumeMonitoring={() => setMonitoringEnabled(true)}
                      />
                    )}
                    {phoneTab === 'Tasks' && (
                      <PhoneTasksScreen
                        tasks={tasks}
                        focusBlocks={focusBlocks}
                        apps={apps}
                        nowMs={simClockMs}
                        activeFocusId={activeFocus?.id ?? null}
                        onAddTask={handleAddTask}
                        onCompleteTask={handleCompleteTask}
                        onDeleteTask={handleDeleteTask}
                        onUpdateFocusBlock={handleUpdateFocusBlock}
                      />
                    )}
                  </div>

                  <nav
                    aria-label="Dojo app tabs"
                    className="grid grid-cols-5 border-t border-[#E2E4DF] bg-white px-1 py-2"
                  >
                    {(
                      [
                        ['Today', CalendarClock],
                        ['Apps', LayoutGrid],
                        ['Tasks', CheckSquare],
                        ['History', History],
                        ['Health', ShieldAlert],
                      ] as const
                    ).map(([label, Icon]) => {
                      const active = phoneTab === label;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setPhoneTab(label)}
                          className={`flex flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition-colors ${
                            active ? 'text-[#235347]' : 'text-[#585D59] hover:text-[#171917]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </nav>
                </>
              )}
            </div>

            <div className="flex h-5 items-center justify-center bg-white">
              <span className="h-1 w-24 rounded-full bg-[#1D1F1D]/20" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Right: Controls & State Machine Inspector */}
        <div className="space-y-5 min-w-0">
          <section className="rounded-xl border border-[#E2E4DF] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#171917]">Open an app on the Pixel</h2>
            <p className="mt-1 text-xs text-[#585D59]">
              Enabled apps trigger the gatekeeping check-in popup. Instagram starts on Shifu (Strict) so you can test the 15-minute cooldown right away.
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {apps.map((app) => (
                <button
                  key={app.packageName}
                  type="button"
                  onClick={() => launchApp(app.packageName)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    app.isAllowListed
                      ? 'border-[#E2E4DF] bg-[#FAFAF8] text-[#585D59] hover:bg-[#EEEEEA]'
                      : app.enabled
                        ? 'border-[#C8D7D2] bg-[#E8F0ED] text-[#173A31] hover:bg-[#DCE8E3]'
                        : 'border-[#E2E4DF] bg-white text-[#585D59] hover:bg-[#F6F6F3]'
                  }`}
                >
                  Open {app.label}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#E2E4DF] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#171917]">Test engine rules</h2>
            <p className="mt-1 text-xs text-[#585D59]">
              Fast-forward timers, Shifu cooldown, grace period switches, screen-off sleep, and reboot recovery.
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={session.state === SessionState.IDLE}
                onClick={() => simulateLeaveAndReturn(15)}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] disabled:opacity-40 whitespace-nowrap"
              >
                Leave 15s &amp; return
              </button>
              <button
                type="button"
                disabled={session.state === SessionState.IDLE}
                onClick={() => simulateLeaveAndReturn(45)}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] disabled:opacity-40 whitespace-nowrap"
              >
                Leave 45s &amp; return
              </button>
              <button
                type="button"
                disabled={session.state !== SessionState.ACTIVE}
                onClick={jumpToWarning}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] disabled:opacity-40 whitespace-nowrap"
              >
                Jump to 60s left
              </button>
              <button
                type="button"
                disabled={
                  session.state !== SessionState.ACTIVE &&
                  session.state !== SessionState.WARNING &&
                  session.state !== SessionState.COOLDOWN
                }
                onClick={expireNow}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] disabled:opacity-40 whitespace-nowrap"
              >
                {session.state === SessionState.COOLDOWN ? 'End cooldown' : 'Expire clock'}
              </button>
              <button
                type="button"
                onClick={toggleScreenOff}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] whitespace-nowrap"
              >
                {screenOff ? 'Unlock screen' : 'Turn screen off'}
              </button>
              <button
                type="button"
                onClick={simulateReboot}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] whitespace-nowrap"
              >
                Simulate reboot
              </button>
              <button
                type="button"
                onClick={() => {
                  setScreenOff(false);
                  setShowOnboarding(true);
                }}
                className="rounded-lg border border-[#E2E4DF] bg-white px-3 py-2 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] whitespace-nowrap"
              >
                Preview onboarding
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#EEEEEA] pt-3">
              <span className="text-[11px] font-medium text-[#585D59]">Jump clock:</span>
              {(
                [
                  ['Study (10:15)', 10, 15],
                  ['Work (14:00)', 14, 0],
                  ['Free (19:00)', 19, 0],
                  ['Sleep (23:00)', 23, 0],
                ] as const
              ).map(([label, h, m]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setSimTimeOfDay(h, m)}
                  className="rounded-md border border-[#E2E4DF] bg-[#F6F6F3] px-2.5 py-1 text-[11px] font-medium text-[#171917] transition-colors hover:bg-[#EEEEEA] whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#E2E4DF] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#235347]" />
                <h2 className="text-sm font-semibold text-[#171917]">Session state machine</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSession(createIdleSession(simClockMs));
                  setForegroundPkg('dev.dojo.app');
                  setActiveBanner(null);
                  setNotificationToast(null);
                  setValidationError(null);
                }}
                className="text-xs font-medium text-[#585D59] hover:text-[#171917]"
              >
                Reset session
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {STATE_FLOW.map((st) => {
                const active = session.state === st;
                return (
                  <span
                    key={st}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                      active ? 'bg-[#235347] text-white' : 'bg-[#F6F6F3] text-[#585D59]'
                    }`}
                  >
                    {st}
                  </span>
                );
              })}
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[#EEEEEA] pt-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-[#585D59]">App</dt>
                <dd className="mt-0.5 font-medium text-[#171917]">{session.appLabel ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[#585D59]">Persona</dt>
                <dd className="mt-0.5 font-medium text-[#171917]">
                  {session.persona ? PERSONA_LABELS[session.persona].name : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#585D59]">Purpose</dt>
                <dd className="mt-0.5 font-medium text-[#171917] truncate">
                  {session.purpose ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#585D59]">Allocated</dt>
                <dd className="mt-0.5 font-mono text-[#171917] tabular-nums">
                  {session.allocatedMinutes ? `${session.allocatedMinutes}m` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#585D59]">Remaining</dt>
                <dd className="mt-0.5 font-mono text-[#171917] tabular-nums">
                  {session.state === SessionState.COOLDOWN
                    ? formatDurationMs(cooldownRemainingMs)
                    : session.state === SessionState.ACTIVE || session.state === SessionState.WARNING
                      ? formatDurationMs(remainingMs)
                      : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#585D59]">Unlocks today</dt>
                <dd className="mt-0.5 font-mono text-[#171917] tabular-nums">{unlocksToday} / 2</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-[#E2E4DF] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#171917]">Recent transitions</h2>
            {logs.length === 0 ? (
              <p className="mt-2 text-xs text-[#585D59]">
                Open an app above to watch live state transitions and emitted effects.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#EEEEEA]">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-0.5 py-2 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="font-mono text-[11px] text-[#171917]">
                      {log.fromState} → {log.toState}
                    </div>
                    <div className="truncate text-[11px] text-[#585D59]">
                      {log.eventType} · {log.note}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
