import {
  CalendarEventItem,
  FocusBlock,
  FreeGap,
  ManagedAppConfig,
  Persona,
  TaskItem,
  TaskPriority,
  TaskRepeat,
  TimelineItem,
} from './types';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  [TaskPriority.HIGH]: 3,
  [TaskPriority.MEDIUM]: 2,
  [TaskPriority.LOW]: 1,
};

export function isMinuteInRange(
  currentMinuteOfDay: number,
  startMinuteOfDay: number,
  endMinuteOfDay: number,
): boolean {
  if (startMinuteOfDay === endMinuteOfDay) return false;
  if (startMinuteOfDay < endMinuteOfDay) {
    return currentMinuteOfDay >= startMinuteOfDay && currentMinuteOfDay < endMinuteOfDay;
  }
  // Wraps past midnight (e.g., Sleep 22:30 -> 06:30)
  return currentMinuteOfDay >= startMinuteOfDay || currentMinuteOfDay < endMinuteOfDay;
}

export function getActiveFocusBlock(
  focusBlocks: FocusBlock[],
  calendarEvents: CalendarEventItem[],
  nowMs: number,
): FocusBlock | null {
  const now = new Date(nowMs);
  const day = now.getDay();
  const minOfDay = now.getHours() * 60 + now.getMinutes();

  for (const block of focusBlocks) {
    if (!block.enabled) continue;

    // Calendar-triggered focus block
    if (block.calendarTitleMatch && block.calendarTitleMatch.trim().length > 0) {
      const needle = block.calendarTitleMatch.trim().toLowerCase();
      const matchedEvent = calendarEvents.find(
        (ev) =>
          nowMs >= ev.startMs &&
          nowMs < ev.endMs &&
          (ev.isFocusTrigger || ev.title.toLowerCase().includes(needle)),
      );
      if (matchedEvent) return block;
    }

    // Time-window focus block
    if (block.daysOfWeek.includes(day)) {
      const startMin = block.startHour * 60 + block.startMinute;
      const endMin = block.endHour * 60 + block.endMinute;
      if (isMinuteInRange(minOfDay, startMin, endMin)) {
        return block;
      }
    }
  }

  return null;
}

/**
 * Resolves effective strictness persona during active focus hours.
 * Never mutates the app's configured base persona.
 */
export function resolveEffectivePersona(
  app: ManagedAppConfig,
  focusBlocks: FocusBlock[],
  calendarEvents: CalendarEventItem[],
  nowMs: number,
): { persona: Persona; escalatedByFocus: FocusBlock | null } {
  const activeFocus = getActiveFocusBlock(focusBlocks, calendarEvents, nowMs);
  if (activeFocus && activeFocus.escalatedPackages.includes(app.packageName)) {
    return { persona: Persona.SHIFU, escalatedByFocus: activeFocus };
  }
  return { persona: app.persona, escalatedByFocus: null };
}

export function computeFreeGaps(
  events: CalendarEventItem[],
  dayStartMs: number,
  dayEndMs: number,
  minGapMinutes = 15,
): FreeGap[] {
  const clipped = events
    .filter((ev) => ev.endMs > dayStartMs && ev.startMs < dayEndMs)
    .map((ev) => ({
      startMs: Math.max(ev.startMs, dayStartMs),
      endMs: Math.min(ev.endMs, dayEndMs),
    }))
    .sort((a, b) => a.startMs - b.startMs);

  // Merge overlapping calendar events
  const merged: Array<{ startMs: number; endMs: number }> = [];
  for (const iv of clipped) {
    const last = merged[merged.length - 1];
    if (last && iv.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, iv.endMs);
    } else {
      merged.push({ ...iv });
    }
  }

  const gaps: FreeGap[] = [];
  let cursor = dayStartMs;
  for (const iv of merged) {
    const gapMins = Math.floor((iv.startMs - cursor) / 60_000);
    if (gapMins >= minGapMinutes) {
      gaps.push({ startMs: cursor, endMs: iv.startMs, durationMinutes: gapMins });
    }
    cursor = Math.max(cursor, iv.endMs);
  }
  const trailingMins = Math.floor((dayEndMs - cursor) / 60_000);
  if (trailingMins >= minGapMinutes) {
    gaps.push({ startMs: cursor, endMs: dayEndMs, durationMinutes: trailingMins });
  }
  return gaps;
}

/**
 * Picks the next task by simple transparent rules:
 * 1. Nearest deadline first
 * 2. Higher priority breaks deadline ties (or within same calendar day)
 * 3. Prefer tasks that fit inside the available free gap
 */
export function suggestNextTask(
  tasks: TaskItem[],
  availableGapMinutes: number,
): { task: TaskItem | null; reason: string } {
  const open = tasks.filter((t) => !t.completed);
  if (open.length === 0) {
    return { task: null, reason: 'No open tasks right now.' };
  }

  const fitting = open.filter((t) => t.estimateMinutes <= availableGapMinutes);
  const pool = fitting.length > 0 ? fitting : open;

  const sorted = [...pool].sort((a, b) => {
    if (a.deadlineMs !== b.deadlineMs) return a.deadlineMs - b.deadlineMs;
    const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (pDiff !== 0) return pDiff;
    return a.estimateMinutes - b.estimateMinutes;
  });

  const pick = sorted[0];
  const fits = pick.estimateMinutes <= availableGapMinutes;
  const reason = fits
    ? `Nearest deadline · ${pick.priority.toLowerCase()} priority · fits ${availableGapMinutes}m gap`
    : `Nearest deadline · ${pick.priority.toLowerCase()} priority · needs ${pick.estimateMinutes}m (next gap ${availableGapMinutes}m)`;
  return { task: pick, reason };
}

export function getNextDueTask(tasks: TaskItem[]): TaskItem | null {
  const open = tasks.filter((t) => !t.completed);
  if (open.length === 0) return null;
  return [...open].sort((a, b) => {
    if (a.deadlineMs !== b.deadlineMs) return a.deadlineMs - b.deadlineMs;
    return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  })[0];
}

export function getNextReminderTrigger(
  tasks: TaskItem[],
  nowMs: number,
): { task: TaskItem; triggerAtMs: number } | null {
  const candidates = tasks
    .filter((t) => !t.completed)
    .map((task) => ({
      task,
      triggerAtMs: task.deadlineMs - task.reminderLeadMinutes * 60_000,
    }))
    .filter((c) => c.triggerAtMs > nowMs)
    .sort((a, b) => a.triggerAtMs - b.triggerAtMs);
  return candidates[0] ?? null;
}

export function advanceRepeatingTask(task: TaskItem): TaskItem {
  if (task.repeat === TaskRepeat.NONE) {
    return { ...task, completed: true };
  }
  const d = new Date(task.deadlineMs);
  if (task.repeat === TaskRepeat.DAILY) {
    d.setDate(d.getDate() + 1);
  } else if (task.repeat === TaskRepeat.WEEKLY) {
    d.setDate(d.getDate() + 7);
  } else if (task.repeat === TaskRepeat.WEEKDAYS) {
    do {
      d.setDate(d.getDate() + 1);
    } while (d.getDay() === 0 || d.getDay() === 6);
  }
  return {
    ...task,
    completed: false,
    deadlineMs: d.getTime(),
  };
}

export function buildTodayTimeline(
  events: CalendarEventItem[],
  tasks: TaskItem[],
  nowMs: number,
): { items: TimelineItem[]; gaps: FreeGap[]; nextGapMinutes: number } {
  const dayStart = new Date(nowMs);
  dayStart.setHours(7, 0, 0, 0);
  const dayEnd = new Date(nowMs);
  dayEnd.setHours(22, 0, 0, 0);

  const sameDayStart = new Date(nowMs);
  sameDayStart.setHours(0, 0, 0, 0);
  const sameDayEnd = new Date(nowMs);
  sameDayEnd.setHours(23, 59, 59, 999);

  const todayEvents = events.filter(
    (ev) => ev.endMs > sameDayStart.getTime() && ev.startMs < sameDayEnd.getTime(),
  );
  const todayTasks = tasks.filter(
    (t) =>
      !t.completed &&
      t.deadlineMs >= sameDayStart.getTime() &&
      t.deadlineMs <= sameDayEnd.getTime(),
  );

  const gaps = computeFreeGaps(todayEvents, dayStart.getTime(), dayEnd.getTime(), 15);
  const items: TimelineItem[] = [
    ...todayEvents.map((event) => ({
      kind: 'EVENT' as const,
      startMs: event.startMs,
      endMs: event.endMs,
      event,
    })),
    ...gaps.map((g) => ({
      kind: 'GAP' as const,
      startMs: g.startMs,
      endMs: g.endMs,
      durationMinutes: g.durationMinutes,
    })),
    ...todayTasks.map((task) => ({
      kind: 'TASK' as const,
      startMs: task.deadlineMs,
      endMs: task.deadlineMs,
      task,
    })),
  ].sort((a, b) => a.startMs - b.startMs);

  const upcomingGap = gaps.find((g) => g.endMs > nowMs) ?? gaps[0];
  const nextGapMinutes = upcomingGap
    ? upcomingGap.startMs <= nowMs
      ? Math.max(0, Math.floor((upcomingGap.endMs - nowMs) / 60_000))
      : upcomingGap.durationMinutes
    : 0;

  return { items, gaps, nextGapMinutes };
}

export function buildMorningPlanNotification(params: {
  eventsCount: number;
  openTasks: TaskItem[];
  suggestedTask: TaskItem | null;
  totalGapMinutes: number;
}): { title: string; body: string } {
  const dueCount = params.openTasks.length;
  const pickLine = params.suggestedTask
    ? `Start with "${params.suggestedTask.title}" (${params.suggestedTask.estimateMinutes}m).`
    : 'No urgent tasks due today.';
  return {
    title: "Sensei's plan for today",
    body: `${params.eventsCount} events · ${dueCount} tasks · ${params.totalGapMinutes}m free. ${pickLine}`,
  };
}

export function buildEveningReviewNotification(params: {
  completedToday: number;
  openRemaining: number;
  keptSessions: number;
  overrunSessions: number;
}): { title: string; body: string } {
  return {
    title: 'Evening review',
    body: `${params.completedToday} done, ${params.openRemaining} left. Sessions: ${params.keptSessions} kept, ${params.overrunSessions} overrun. Reset cleanly for tomorrow.`,
  };
}
