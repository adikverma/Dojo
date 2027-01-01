export enum Persona {
  SENPAI = 'SENPAI',
  SENSEI = 'SENSEI',
  SHIFU = 'SHIFU',
}

export enum SessionState {
  IDLE = 'IDLE',
  ASKING = 'ASKING',
  ACTIVE = 'ACTIVE',
  WARNING = 'WARNING',
  EXPIRED = 'EXPIRED',
  COOLDOWN = 'COOLDOWN',
}

export enum TaskPriority {
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum TaskRepeat {
  NONE = 'NONE',
  DAILY = 'DAILY',
  WEEKDAYS = 'WEEKDAYS',
  WEEKLY = 'WEEKLY',
}

export enum FocusKind {
  STUDY = 'STUDY',
  WORK = 'WORK',
  SLEEP = 'SLEEP',
}

export interface TaskItem {
  id: string;
  title: string;
  notes: string;
  deadlineMs: number;
  priority: TaskPriority;
  estimateMinutes: number;
  repeat: TaskRepeat;
  reminderLeadMinutes: number; // e.g. 0, 10, 15, 30, 60
  completed: boolean;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  calendarName: string;
  startMs: number;
  endMs: number;
  isFocusTrigger?: boolean;
}

export interface FocusBlock {
  id: string;
  label: string;
  kind: FocusKind;
  enabled: boolean;
  /** 0 = Sun ... 6 = Sat */
  daysOfWeek: number[];
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  /** Optional calendar event title substring to activate Shifu automatically */
  calendarTitleMatch: string | null;
  escalatedPackages: string[];
}

export interface FreeGap {
  startMs: number;
  endMs: number;
  durationMinutes: number;
}

export type TimelineItem =
  | { kind: 'EVENT'; startMs: number; endMs: number; event: CalendarEventItem }
  | { kind: 'TASK'; startMs: number; endMs: number; task: TaskItem }
  | { kind: 'GAP'; startMs: number; endMs: number; durationMinutes: number }
  | { kind: 'FOCUS'; startMs: number; endMs: number; block: FocusBlock };

export interface ManagedAppConfig {
  packageName: string;
  label: string;
  enabled: boolean;
  persona: Persona;
  purposes: string[];
  usedTodayMinutes: number;
  dailyBudgetMinutes: number | null; // null = no daily cap
  category: string;
  isAllowListed?: boolean;
}

export interface DailyScreenTimeRecord {
  dateKey: string; // YYYY-MM-DD (local date)
  packageName: string;
  durationMs: number;
  sessionsCount: number;
}

export interface SessionHistoryRecord {
  id: string;
  dateKey: string;
  packageName: string;
  appLabel: string;
  persona: Persona;
  purpose: string;
  plannedMinutes: number;
  actualMinutes: number;
  outcome: 'KEPT' | 'OVERRUN';
  extensionMinutes: number;
  extensionReason: string | null;
  startedAtMs: number;
  endedAtMs: number;
}

export interface EmergencyUnlockRecord {
  id: string;
  dateKey: string;
  packageName: string;
  appLabel: string;
  sentence: string;
  unlockedAtMs: number;
}

export interface RawUsageEvent {
  packageName: string;
  eventType: 'RESUMED' | 'PAUSED' | 'SCREEN_OFF';
  timestampMs: number;
}

export interface SessionSnapshot {
  state: SessionState;
  packageName: string | null;
  appLabel: string | null;
  persona: Persona | null;
  purpose: string | null;
  startedAtMs: number | null;
  allocatedMinutes: number | null;
  warningAtMs: number | null;
  expiresAtMs: number | null;
  cooldownUntilMs: number | null;
  leftForegroundAtMs: number | null;
  extensionUsed: boolean;
  extensionReason: string | null;
  extensionMinutes: number;
  lastUpdatedAtMs: number;
}

export type SessionEffect =
  | { type: 'NONE' }
  | { type: 'SHOW_CHECK_IN'; packageName: string; appLabel: string; persona: Persona }
  | { type: 'HIDE_OVERLAY' }
  | { type: 'SCHEDULE_TIMER'; delayMs: number; reason: 'WARNING' | 'EXPIRE' | 'COOLDOWN_END' }
  | { type: 'CANCEL_TIMER' }
  | { type: 'SHOW_WARNING_BANNER'; message: string; persona: Persona }
  | { type: 'SHOW_GENTLE_EXPIRY'; message: string }
  | { type: 'SHOW_FIRM_EXPIRY_OVERLAY'; message: string; canExtend: boolean }
  | { type: 'SHOW_COOLDOWN_OVERLAY'; message: string; remainingMs: number }
  | { type: 'GO_HOME' }
  | { type: 'POST_NOTIFICATION'; title: string; body: string }
  | {
      type: 'RECORD_USAGE';
      packageName: string;
      appLabel: string;
      persona: Persona;
      durationMs: number;
      plannedMinutes: number;
      extensionMinutes: number;
      extensionReason: string | null;
      outcome: 'KEPT' | 'OVERRUN';
      startedAtMs: number;
      endedAtMs: number;
      purpose: string | null;
    }
  | {
      type: 'RECORD_EMERGENCY_UNLOCK';
      packageName: string;
      appLabel: string;
      sentence: string;
      atMs: number;
    }
  | { type: 'FAIL_OPEN'; reason: string }
  | { type: 'VALIDATION_ERROR'; message: string };

export interface TransitionResult {
  snapshot: SessionSnapshot;
  effects: SessionEffect[];
  nextWakeDelayMs: number | null;
}

export type SessionEvent =
  | {
      type: 'APP_FOREGROUNDED';
      packageName: string | null | undefined;
      appConfig: ManagedAppConfig | null;
      nowMs: number;
      monitoringEnabled: boolean;
      dailyBudgetExceeded?: boolean;
    }
  | {
      type: 'APP_BACKGROUNDED';
      packageName: string;
      nowMs: number;
    }
  | {
      type: 'SUBMIT_CHECK_IN';
      purpose: string;
      durationMinutes: number;
      nowMs: number;
    }
  | {
      type: 'NEVER_MIND';
      nowMs: number;
    }
  | {
      type: 'TIMER_FIRED';
      nowMs: number;
    }
  | {
      type: 'REQUEST_EXTENSION';
      additionalMinutes: number;
      reason: string;
      nowMs: number;
    }
  | {
      type: 'EMERGENCY_UNLOCK';
      sentence: string;
      countdownCompleted: boolean;
      unlocksToday: number;
      nowMs: number;
    }
  | {
      type: 'RETURN_HOME_CONFIRMED';
      nowMs: number;
    }
  | {
      type: 'RESUME_AFTER_RESTART';
      foregroundPackage: string | null;
      nowMs: number;
    }
  | {
      type: 'SCREEN_OFF';
      nowMs: number;
    }
  | {
      type: 'STOP_MONITORING';
      nowMs: number;
    };

export interface PermissionItem {
  id:
    | 'usage_access'
    | 'overlay'
    | 'notifications'
    | 'fgs_special_use'
    | 'boot_completed'
    | 'battery_optimization'
    | 'read_calendar'
    | 'exact_alarm';
  title: string;
  plainExplanation: string;
  settingsLocation: string;
  optional: boolean;
  granted: boolean;
  phase: 1 | 3;
}

export interface TransitionLogEntry {
  id: string;
  timestampMs: number;
  eventType: string;
  fromState: SessionState;
  toState: SessionState;
  note: string;
}

export interface DojoExportBundle {
  schemaVersion: 2 | 3;
  exportedAtMs: number;
  managedApps: ManagedAppConfig[];
  dailyScreenTime: DailyScreenTimeRecord[];
  sessionHistory: SessionHistoryRecord[];
  emergencyUnlocks: EmergencyUnlockRecord[];
  monitoringEnabled: boolean;
  tasks?: TaskItem[];
  focusBlocks?: FocusBlock[];
}
