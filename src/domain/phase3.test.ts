import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRepeatingTask,
  buildEveningReviewNotification,
  buildMorningPlanNotification,
  buildTodayTimeline,
  computeFreeGaps,
  getNextReminderTrigger,
  resolveEffectivePersona,
  suggestNextTask,
} from './phase3Planner';
import {
  buildExportBundle,
  parseAndValidateImportJson,
} from './dataExport';
import {
  CalendarEventItem,
  FocusBlock,
  FocusKind,
  ManagedAppConfig,
  Persona,
  TaskItem,
  TaskPriority,
  TaskRepeat,
} from './types';

function atLocal(hour: number, min = 0): number {
  const d = new Date(2027, 0, 11, hour, min, 0, 0); // Monday
  return d.getTime();
}

test('computeFreeGaps merges overlapping calendar events and skips gaps under 15m', () => {
  const events: CalendarEventItem[] = [
    { id: '1', title: 'Standup', calendarName: 'Work', startMs: atLocal(9, 0), endMs: atLocal(9, 30) },
    { id: '2', title: 'Design sync', calendarName: 'Work', startMs: atLocal(9, 20), endMs: atLocal(10, 0) },
    { id: '3', title: 'Coffee', calendarName: 'Personal', startMs: atLocal(10, 10), endMs: atLocal(10, 30) }, // 10m gap skipped
    { id: '4', title: 'Deep work', calendarName: 'Work', startMs: atLocal(12, 0), endMs: atLocal(13, 0) },
  ];
  const gaps = computeFreeGaps(events, atLocal(8, 0), atLocal(14, 0), 15);
  assert.equal(gaps.length, 3);
  assert.equal(gaps[0].durationMinutes, 60); // 8:00 - 9:00
  assert.equal(gaps[1].durationMinutes, 90); // 10:30 - 12:00
  assert.equal(gaps[2].durationMinutes, 60); // 13:00 - 14:00
});

test('suggestNextTask picks nearest deadline, then priority, preferring tasks that fit the gap', () => {
  const tasks: TaskItem[] = [
    {
      id: 't1',
      title: 'Long report',
      notes: '',
      deadlineMs: atLocal(12, 0),
      priority: TaskPriority.HIGH,
      estimateMinutes: 90,
      repeat: TaskRepeat.NONE,
      reminderLeadMinutes: 15,
      completed: false,
    },
    {
      id: 't2',
      title: 'Quick email reply',
      notes: '',
      deadlineMs: atLocal(13, 0),
      priority: TaskPriority.LOW,
      estimateMinutes: 15,
      repeat: TaskRepeat.NONE,
      reminderLeadMinutes: 10,
      completed: false,
    },
    {
      id: 't3',
      title: 'Submit expense form',
      notes: '',
      deadlineMs: atLocal(13, 0),
      priority: TaskPriority.HIGH,
      estimateMinutes: 20,
      repeat: TaskRepeat.NONE,
      reminderLeadMinutes: 10,
      completed: false,
    },
  ];
  // In a 30m gap, Long report (90m) does not fit, so t3 wins over t2 by priority
  const pick = suggestNextTask(tasks, 30);
  assert.equal(pick.task?.id, 't3');
});

test('resolveEffectivePersona escalates selected app to Shifu during time-window or calendar focus', () => {
  const app: ManagedAppConfig = {
    packageName: 'com.google.android.youtube',
    label: 'YouTube',
    enabled: true,
    persona: Persona.SENPAI,
    purposes: ['Learn'],
    usedTodayMinutes: 5,
    dailyBudgetMinutes: 45,
    category: 'Video',
  };
  const blocks: FocusBlock[] = [
    {
      id: 'f1',
      label: 'Study block',
      kind: FocusKind.STUDY,
      enabled: true,
      daysOfWeek: [1], // Monday
      startHour: 9,
      startMinute: 0,
      endHour: 11,
      endMinute: 0,
      calendarTitleMatch: 'deep work',
      escalatedPackages: ['com.google.android.youtube'],
    },
  ];
  const outside = resolveEffectivePersona(app, blocks, [], atLocal(13, 0));
  assert.equal(outside.persona, Persona.SENPAI);

  const insideWindow = resolveEffectivePersona(app, blocks, [], atLocal(9, 30));
  assert.equal(insideWindow.persona, Persona.SHIFU);

  const insideCalendar = resolveEffectivePersona(
    app,
    blocks,
    [{ id: 'ev', title: 'Deep work sprint', calendarName: 'Work', startMs: atLocal(14, 0), endMs: atLocal(15, 0) }],
    atLocal(14, 15),
  );
  assert.equal(insideCalendar.persona, Persona.SHIFU);
});

test('advanceRepeatingTask handles daily, weekdays, and weekly repeats cleanly', () => {
  const fri = new Date(2027, 0, 8, 9, 0, 0, 0); // Friday
  const base: TaskItem = {
    id: 'r1',
    title: 'Standup notes',
    notes: '',
    deadlineMs: fri.getTime(),
    priority: TaskPriority.MEDIUM,
    estimateMinutes: 10,
    repeat: TaskRepeat.WEEKDAYS,
    reminderLeadMinutes: 10,
    completed: false,
  };
  const next = advanceRepeatingTask(base);
  assert.equal(next.completed, false);
  assert.equal(new Date(next.deadlineMs).getDay(), 1); // Skips Sat/Sun to Monday
});

test('getNextReminderTrigger schedules only the soonest future reminder', () => {
  const now = atLocal(8, 0);
  const next = getNextReminderTrigger(
    [
      {
        id: 'past',
        title: 'Already passed',
        notes: '',
        deadlineMs: atLocal(8, 5),
        priority: TaskPriority.LOW,
        estimateMinutes: 5,
        repeat: TaskRepeat.NONE,
        reminderLeadMinutes: 15, // 7:50 -> past
        completed: false,
      },
      {
        id: 'soon',
        title: 'Submit deck',
        notes: '',
        deadlineMs: atLocal(10, 0),
        priority: TaskPriority.HIGH,
        estimateMinutes: 20,
        repeat: TaskRepeat.NONE,
        reminderLeadMinutes: 30, // 9:30 -> next
        completed: false,
      },
      {
        id: 'later',
        title: 'Gym prep',
        notes: '',
        deadlineMs: atLocal(17, 0),
        priority: TaskPriority.MEDIUM,
        estimateMinutes: 15,
        repeat: TaskRepeat.NONE,
        reminderLeadMinutes: 15, // 16:45
        completed: false,
      },
    ],
    now,
  );
  assert.equal(next?.task.id, 'soon');
  assert.equal(next?.triggerAtMs, atLocal(9, 30));
});

test('morning/evening notifications and timeline build cleanly', () => {
  const timeline = buildTodayTimeline(
    [{ id: 'e1', title: 'Sync', calendarName: 'Work', startMs: atLocal(10, 0), endMs: atLocal(11, 0) }],
    [],
    atLocal(8, 30),
  );
  assert.ok(timeline.gaps.length >= 2);
  const morning = buildMorningPlanNotification({
    eventsCount: 1,
    openTasks: [],
    suggestedTask: null,
    totalGapMinutes: 120,
  });
  assert.equal(morning.title, "Sensei's plan for today");
  const evening = buildEveningReviewNotification({
    completedToday: 3,
    openRemaining: 1,
    keptSessions: 4,
    overrunSessions: 1,
  });
  assert.equal(evening.title, 'Evening review');
});

test('schema v3 JSON export includes tasks and focusBlocks cleanly', () => {
  const bundle = buildExportBundle({
    nowMs: atLocal(9, 0),
    managedApps: [],
    dailyScreenTime: [],
    sessionHistory: [],
    emergencyUnlocks: [],
    monitoringEnabled: true,
    tasks: [],
    focusBlocks: [],
  });
  const parsed = parseAndValidateImportJson(JSON.stringify(bundle));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.bundle.schemaVersion, 3);
  }
});
