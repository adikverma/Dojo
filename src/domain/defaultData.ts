import {
  CalendarEventItem,
  DailyScreenTimeRecord,
  FocusBlock,
  FocusKind,
  ManagedAppConfig,
  PermissionItem,
  Persona,
  SessionHistoryRecord,
  TaskItem,
  TaskPriority,
  TaskRepeat,
} from './types';
import { getLast7DateKeys, toDateKey } from './usageEventsCalculator';

export const DEFAULT_APPS: ManagedAppConfig[] = [
  {
    packageName: 'com.instagram.android',
    label: 'Instagram',
    enabled: true,
    persona: Persona.SHIFU,
    purposes: ['Reply to messages', 'Post', 'Check stories', 'Look something up', 'Just browsing'],
    usedTodayMinutes: 14,
    dailyBudgetMinutes: 30,
    category: 'Social',
  },
  {
    packageName: 'com.snapchat.android',
    label: 'Snapchat',
    enabled: true,
    persona: Persona.SENSEI,
    purposes: ['Reply', 'Send a snap', 'Stories', 'Browsing'],
    usedTodayMinutes: 6,
    dailyBudgetMinutes: 20,
    category: 'Social',
  },
  {
    packageName: 'com.google.android.youtube',
    label: 'YouTube',
    enabled: true,
    persona: Persona.SENPAI,
    purposes: ['Specific video', 'Learn', 'Music or podcast', 'Browsing'],
    usedTodayMinutes: 23,
    dailyBudgetMinutes: 45,
    category: 'Video',
  },
  {
    packageName: 'com.strava',
    label: 'Strava',
    enabled: true,
    persona: Persona.SENPAI,
    purposes: ['My activity', 'Upload', 'Friends', 'Browsing'],
    usedTodayMinutes: 9,
    dailyBudgetMinutes: 15,
    category: 'Fitness',
  },
  {
    packageName: 'com.reddit.frontpage',
    label: 'Reddit',
    enabled: false,
    persona: Persona.SENSEI,
    purposes: ['Do one task', 'Browsing'],
    usedTodayMinutes: 4,
    dailyBudgetMinutes: null,
    category: 'Reading',
  },
  {
    packageName: 'com.google.android.dialer',
    label: 'Phone',
    enabled: false,
    persona: Persona.SENPAI,
    purposes: ['Do one task'],
    usedTodayMinutes: 3,
    dailyBudgetMinutes: null,
    category: 'System',
    isAllowListed: true,
  },
  {
    packageName: 'com.google.android.apps.messaging',
    label: 'Messages',
    enabled: false,
    persona: Persona.SENPAI,
    purposes: ['Do one task'],
    usedTodayMinutes: 7,
    dailyBudgetMinutes: null,
    category: 'System',
    isAllowListed: true,
  },
  {
    packageName: 'com.android.settings',
    label: 'Settings',
    enabled: false,
    persona: Persona.SENPAI,
    purposes: ['Do one task'],
    usedTodayMinutes: 2,
    dailyBudgetMinutes: null,
    category: 'System',
    isAllowListed: true,
  },
  {
    packageName: 'com.google.android.apps.walletnfcrel',
    label: 'Google Wallet',
    enabled: false,
    persona: Persona.SENPAI,
    purposes: ['Do one task'],
    usedTodayMinutes: 1,
    dailyBudgetMinutes: null,
    category: 'Payments',
    isAllowListed: true,
  },
];

function todayAt(nowMs: number, hour: number, minute = 0): number {
  const d = new Date(nowMs);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

export function createSeedTasks(nowMs: number): TaskItem[] {
  return [
    {
      id: 'task-1',
      title: 'Finish linear algebra problem set',
      notes: 'Focus on eigenvalues questions 4–8 before seminar.',
      deadlineMs: todayAt(nowMs, 11, 30),
      priority: TaskPriority.HIGH,
      estimateMinutes: 45,
      repeat: TaskRepeat.NONE,
      reminderLeadMinutes: 15,
      completed: false,
    },
    {
      id: 'task-2',
      title: 'Review sprint PRs',
      notes: 'Keep feedback concise.',
      deadlineMs: todayAt(nowMs, 15, 0),
      priority: TaskPriority.MEDIUM,
      estimateMinutes: 25,
      repeat: TaskRepeat.WEEKDAYS,
      reminderLeadMinutes: 10,
      completed: false,
    },
    {
      id: 'task-3',
      title: 'Evening 5km easy run',
      notes: 'Log route cleanly, no scrolling Strava feed afterward.',
      deadlineMs: todayAt(nowMs, 18, 30),
      priority: TaskPriority.LOW,
      estimateMinutes: 35,
      repeat: TaskRepeat.DAILY,
      reminderLeadMinutes: 30,
      completed: false,
    },
  ];
}

export function createSeedCalendarEvents(nowMs: number): CalendarEventItem[] {
  return [
    {
      id: 'cal-1',
      title: 'Morning standup',
      calendarName: 'Work',
      startMs: todayAt(nowMs, 9, 0),
      endMs: todayAt(nowMs, 9, 30),
    },
    {
      id: 'cal-2',
      title: 'Deep work sprint',
      calendarName: 'Work',
      startMs: todayAt(nowMs, 10, 0),
      endMs: todayAt(nowMs, 11, 30),
      isFocusTrigger: true,
    },
    {
      id: 'cal-3',
      title: 'Lunch break',
      calendarName: 'Personal',
      startMs: todayAt(nowMs, 12, 30),
      endMs: todayAt(nowMs, 13, 15),
    },
    {
      id: 'cal-4',
      title: 'Algorithms seminar',
      calendarName: 'Study',
      startMs: todayAt(nowMs, 16, 0),
      endMs: todayAt(nowMs, 17, 15),
      isFocusTrigger: true,
    },
  ];
}

export const DEFAULT_FOCUS_BLOCKS: FocusBlock[] = [
  {
    id: 'focus-study',
    label: 'Study focus',
    kind: FocusKind.STUDY,
    enabled: true,
    daysOfWeek: [1, 2, 3, 4, 5],
    startHour: 9,
    startMinute: 0,
    endHour: 12,
    endMinute: 0,
    calendarTitleMatch: 'seminar',
    escalatedPackages: ['com.instagram.android', 'com.snapchat.android', 'com.google.android.youtube'],
  },
  {
    id: 'focus-work',
    label: 'Work block',
    kind: FocusKind.WORK,
    enabled: true,
    daysOfWeek: [1, 2, 3, 4, 5],
    startHour: 13,
    startMinute: 30,
    endHour: 17,
    endMinute: 0,
    calendarTitleMatch: 'deep work',
    escalatedPackages: ['com.instagram.android', 'com.google.android.youtube'],
  },
  {
    id: 'focus-sleep',
    label: 'Sleep wind-down',
    kind: FocusKind.SLEEP,
    enabled: true,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    startHour: 22,
    startMinute: 30,
    endHour: 6,
    endMinute: 30,
    calendarTitleMatch: null,
    escalatedPackages: ['com.instagram.android', 'com.snapchat.android', 'com.google.android.youtube', 'com.strava'],
  },
];

export function createSeedDailyScreenTime(nowMs: number): DailyScreenTimeRecord[] {
  const keys = getLast7DateKeys(nowMs);
  const igMins = [28, 34, 22, 19, 31, 25, 14];
  const ytMins = [41, 36, 52, 29, 33, 40, 23];
  const scMins = [11, 14, 9, 12, 8, 10, 6];
  const stMins = [12, 8, 14, 6, 11, 15, 9];

  const rows: DailyScreenTimeRecord[] = [];
  keys.forEach((dateKey, idx) => {
    rows.push({ dateKey, packageName: 'com.instagram.android', durationMs: igMins[idx] * 60_000, sessionsCount: 3 });
    rows.push({ dateKey, packageName: 'com.google.android.youtube', durationMs: ytMins[idx] * 60_000, sessionsCount: 2 });
    rows.push({ dateKey, packageName: 'com.snapchat.android', durationMs: scMins[idx] * 60_000, sessionsCount: 2 });
    rows.push({ dateKey, packageName: 'com.strava', durationMs: stMins[idx] * 60_000, sessionsCount: 1 });
  });
  return rows;
}

export function createSeedSessionHistory(nowMs: number): SessionHistoryRecord[] {
  const today = toDateKey(nowMs);
  const yesterday = toDateKey(nowMs - 86_400_000);
  return [
    {
      id: 'seed-1',
      dateKey: today,
      packageName: 'com.instagram.android',
      appLabel: 'Instagram',
      persona: Persona.SHIFU,
      purpose: 'Reply to messages',
      plannedMinutes: 5,
      actualMinutes: 4,
      outcome: 'KEPT',
      extensionMinutes: 0,
      extensionReason: null,
      startedAtMs: nowMs - 3 * 3600_000,
      endedAtMs: nowMs - 3 * 3600_000 + 4 * 60_000,
    },
    {
      id: 'seed-2',
      dateKey: today,
      packageName: 'com.snapchat.android',
      appLabel: 'Snapchat',
      persona: Persona.SENSEI,
      purpose: 'Reply',
      plannedMinutes: 5,
      actualMinutes: 8,
      outcome: 'OVERRUN',
      extensionMinutes: 3,
      extensionReason: 'Finishing group photo reply',
      startedAtMs: nowMs - 2 * 3600_000,
      endedAtMs: nowMs - 2 * 3600_000 + 8 * 60_000,
    },
    {
      id: 'seed-3',
      dateKey: today,
      packageName: 'com.google.android.youtube',
      appLabel: 'YouTube',
      persona: Persona.SENPAI,
      purpose: 'Learn',
      plannedMinutes: 15,
      actualMinutes: 14,
      outcome: 'KEPT',
      extensionMinutes: 0,
      extensionReason: null,
      startedAtMs: nowMs - 90 * 60_000,
      endedAtMs: nowMs - 76 * 60_000,
    },
    {
      id: 'seed-4',
      dateKey: yesterday,
      packageName: 'com.instagram.android',
      appLabel: 'Instagram',
      persona: Persona.SENSEI,
      purpose: 'Check stories',
      plannedMinutes: 10,
      actualMinutes: 13,
      outcome: 'OVERRUN',
      extensionMinutes: 3,
      extensionReason: 'Reading friend trip update',
      startedAtMs: nowMs - 26 * 3600_000,
      endedAtMs: nowMs - 26 * 3600_000 + 13 * 60_000,
    },
  ];
}

export const DEFAULT_PERMISSIONS: PermissionItem[] = [
  {
    id: 'usage_access',
    title: 'Usage Access',
    plainExplanation:
      'Lets Dojo check which app is in front and compute screen time from resume/pause events. Dojo never reads messages, screens, or typed text.',
    settingsLocation: 'Settings → Apps → Special app access → Usage access → Dojo',
    optional: false,
    granted: true,
    phase: 1,
  },
  {
    id: 'overlay',
    title: 'Display over other apps',
    plainExplanation:
      'Required to show the gatekeeping check-in screen, Sensei time-up overlay, and Shifu cooldown screen.',
    settingsLocation: 'Settings → Apps → Special app access → Display over other apps → Dojo',
    optional: false,
    granted: true,
    phase: 1,
  },
  {
    id: 'notifications',
    title: 'Notifications',
    plainExplanation:
      'Shows the required foreground monitoring notice, 60-second warnings, morning plan, evening review, and task reminders.',
    settingsLocation: 'Settings → Apps → Dojo → Notifications',
    optional: false,
    granted: true,
    phase: 1,
  },
  {
    id: 'fgs_special_use',
    title: 'Foreground monitoring service (specialUse)',
    plainExplanation:
      'Declared with PROPERTY_SPECIAL_USE_FGS_SUBTYPE for Android 14+ so monitoring runs only while your screen is on and unlocked.',
    settingsLocation: 'Built-in manifest declaration (verify active status in Health Check)',
    optional: false,
    granted: true,
    phase: 1,
  },
  {
    id: 'boot_completed',
    title: 'Resume after reboot',
    plainExplanation:
      'Restarts monitoring and reschedules the next exact-alarm task reminder after your Pixel restarts.',
    settingsLocation: 'Granted automatically via RECEIVE_BOOT_COMPLETED',
    optional: false,
    granted: true,
    phase: 1,
  },
  {
    id: 'read_calendar',
    title: 'Calendar (read-only)',
    plainExplanation:
      'Reads already-synced Google Calendar events through CalendarContract.Instances to show your Today timeline and free gaps. Never edits or uploads events.',
    settingsLocation: 'Settings → Apps → Dojo → Permissions → Calendar',
    optional: true,
    granted: true,
    phase: 3,
  },
  {
    id: 'exact_alarm',
    title: 'Alarms & reminders',
    plainExplanation:
      'Schedules only the single next upcoming task reminder plus morning/evening check-ins reliably even in Doze mode.',
    settingsLocation: 'Settings → Apps → Special app access → Alarms & reminders → Dojo',
    optional: true,
    granted: true,
    phase: 3,
  },
  {
    id: 'battery_optimization',
    title: 'Ignore battery optimization',
    plainExplanation:
      'Recommended so Android does not pause the 1.5s screen-on check in the background. Dojo still sleeps completely whenever the screen is off.',
    settingsLocation: 'Settings → Apps → Dojo → App battery usage → Unrestricted',
    optional: true,
    granted: false,
    phase: 1,
  },
];

export const REAL_DEVICE_CHECKLIST = [
  {
    id: 'manifest-no-internet',
    group: 'Offline & Privacy',
    title: 'Confirm merged manifest has zero INTERNET and zero WRITE_CALENDAR',
    howToVerify:
      'Run ./gradlew :app:processDebugManifest and confirm neither INTERNET nor WRITE_CALENDAR appears in the merged manifest.',
  },
  {
    id: 'no-query-all',
    group: 'Offline & Privacy',
    title: 'Confirm app picker lists launcher apps without QUERY_ALL_PACKAGES',
    howToVerify:
      'Open Apps tab on your Pixel. Confirm Instagram, YouTube, Snapchat, and Strava appear and system/banking allow-listed apps cannot be toggled on.',
  },
  {
    id: 'fgs-android-14',
    group: 'Permissions & Service',
    title: 'Verify specialUse foreground service starts without crash on Android 14+',
    howToVerify:
      'Grant Usage Access, Overlay, and Notifications one at a time. Start monitoring and check logcat for zero MissingForegroundServiceTypeException.',
  },
  {
    id: 'calendar-readonly',
    group: 'Phase 3 Calendar & Tasks',
    title: 'Confirm CalendarContract.Instances reads synced Google Calendar offline',
    howToVerify:
      'Grant read-only Calendar permission in Health check. Turn on Airplane mode and confirm today’s synced events and free gaps still load cleanly.',
  },
  {
    id: 'exact-alarm-reboot',
    group: 'Phase 3 Calendar & Tasks',
    title: 'Verify exact-alarm task reminder fires on time and survives reboot',
    howToVerify:
      'Create a task due in 5 minutes with a 2-minute reminder, reboot your Pixel, and confirm ReminderReceiver still notifies at the exact minute.',
  },
  {
    id: 'focus-shifu-escalation',
    group: 'Phase 3 Focus Times',
    title: 'Confirm selected apps escalate to Shifu during study/work/sleep or chosen calendar events',
    howToVerify:
      'Enable a Focus block covering right now with Instagram selected. Open Instagram and verify the check-in header switches to Shifu · Strict without changing the base persona.',
  },
  {
    id: 'resume-pause-accuracy',
    group: 'Phase 2 Screen Time',
    title: 'Cross-check resume/pause daily totals against Digital Wellbeing',
    howToVerify:
      'Use Instagram for 5 minutes and lock screen. Open History → Today and confirm daily total matches within ~1 minute and persists in Room.',
  },
  {
    id: 'shifu-cooldown',
    group: 'Phase 2 Shifu Strict Mode',
    title: 'Verify 15-minute cooldown and emergency unlock limit (max 2/day)',
    howToVerify:
      'Expire a Shifu session, verify cooldown survives reboot, verify exact sentence + 30s wait unlocks twice, and verify a 3rd unlock is refused.',
  },
  {
    id: 'json-saf-roundtrip',
    group: 'Phase 2 Export / Import',
    title: 'Export/import v3 JSON backup through Android SAF picker',
    howToVerify:
      'Export JSON from Settings, confirm zero storage permission prompt, clear app data, and import back with tasks, focus blocks, budgets, and history intact.',
  },
  {
    id: 'battery-daily-check',
    group: 'Battery (<2%/day)',
    title: 'Measure full 24-hour battery impact on Pixel',
    howToVerify:
      'Use adb shell dumpsys batterystats --reset, then inspect adb shell dumpsys batterystats dev.dojo.app after 24 hours. Target under 2%/day and zero wake locks.',
  },
];
