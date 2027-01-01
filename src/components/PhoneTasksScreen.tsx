import { useState } from 'react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import { getNextReminderTrigger } from '../domain/phase3Planner';
import {
  FocusBlock,
  ManagedAppConfig,
  TaskItem,
  TaskPriority,
  TaskRepeat,
} from '../domain/types';

interface PhoneTasksScreenProps {
  tasks: TaskItem[];
  focusBlocks: FocusBlock[];
  apps: ManagedAppConfig[];
  nowMs: number;
  activeFocusId: string | null;
  onAddTask: (task: Omit<TaskItem, 'id' | 'completed'>) => void;
  onCompleteTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateFocusBlock: (block: FocusBlock) => void;
}

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const REMINDER_LEADS = [0, 10, 15, 30, 60];
const REPEAT_LABELS: Record<TaskRepeat, string> = {
  [TaskRepeat.NONE]: 'No repeat',
  [TaskRepeat.DAILY]: 'Daily',
  [TaskRepeat.WEEKDAYS]: 'Weekdays',
  [TaskRepeat.WEEKLY]: 'Weekly',
};

function formatTimeShort(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDeadline(ms: number, nowMs: number): string {
  const d = new Date(ms);
  const now = new Date(nowMs);
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today, ${timeStr}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

function toLocalDateTimeInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function PhoneTasksScreen({
  tasks,
  focusBlocks,
  apps,
  nowMs,
  activeFocusId,
  onAddTask,
  onCompleteTask,
  onDeleteTask,
  onUpdateFocusBlock,
}: PhoneTasksScreenProps) {
  const [subTab, setSubTab] = useState<'tasks' | 'focus'>('tasks');
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [deadlineInput, setDeadlineInput] = useState(() =>
    toLocalDateTimeInput(nowMs + 2 * 3600_000),
  );
  const [priority, setPriority] = useState<TaskPriority>(TaskPriority.MEDIUM);
  const [estimateMinutes, setEstimateMinutes] = useState('30');
  const [repeat, setRepeat] = useState<TaskRepeat>(TaskRepeat.NONE);
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState(15);
  const [formError, setFormError] = useState<string | null>(null);

  const openTasks = [...tasks]
    .filter((t) => !t.completed)
    .sort((a, b) => a.deadlineMs - b.deadlineMs);
  const doneTasks = tasks.filter((t) => t.completed);
  const nextReminder = getNextReminderTrigger(tasks, nowMs);
  const controllableApps = apps.filter((a) => !a.isAllowListed);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Enter a task title.');
      return;
    }
    const parsedDeadline = new Date(deadlineInput).getTime();
    if (!Number.isFinite(parsedDeadline)) {
      setFormError('Choose a valid deadline.');
      return;
    }
    const est = Number(estimateMinutes);
    if (!Number.isFinite(est) || est < 5 || est > 480) {
      setFormError('Estimate must be 5–480 minutes.');
      return;
    }

    onAddTask({
      title: trimmed,
      notes: notes.trim(),
      deadlineMs: parsedDeadline,
      priority,
      estimateMinutes: Math.round(est),
      repeat,
      reminderLeadMinutes,
    });
    setTitle('');
    setNotes('');
    setEstimateMinutes('30');
    setPriority(TaskPriority.MEDIUM);
    setRepeat(TaskRepeat.NONE);
    setReminderLeadMinutes(15);
    setFormError(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-4 px-4 py-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight text-[#171917]">
            {subTab === 'tasks' ? 'Tasks' : 'Focus times'}
          </h2>
          <p className="mt-0.5 text-xs text-[#585D59]">
            {subTab === 'tasks'
              ? 'Deadlines, repeats, and single next exact alarm.'
              : 'Auto-escalate selected apps to Shifu · Strict.'}
          </p>
        </div>
        {subTab === 'tasks' && (
          <button
            type="button"
            onClick={() => {
              setShowForm((s) => !s);
              setDeadlineInput(toLocalDateTimeInput(nowMs + 2 * 3600_000));
              setFormError(null);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#235347] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#1B4238] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showForm ? 'Cancel' : 'New task'}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 rounded-lg bg-[#EEEEEA] p-0.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'tasks'}
          onClick={() => setSubTab('tasks')}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            subTab === 'tasks'
              ? 'bg-white text-[#171917] shadow-xs'
              : 'text-[#585D59] hover:text-[#171917]'
          }`}
        >
          Tasks ({openTasks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'focus'}
          onClick={() => setSubTab('focus')}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            subTab === 'focus'
              ? 'bg-white text-[#171917] shadow-xs'
              : 'text-[#585D59] hover:text-[#171917]'
          }`}
        >
          Focus ({focusBlocks.filter((b) => b.enabled).length})
        </button>
      </div>

      {subTab === 'tasks' ? (
        <div className="space-y-4">
          {nextReminder && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#E2E4DF] bg-white p-3 text-xs">
              <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#235347]" />
              <div className="min-w-0">
                <div className="font-medium text-[#171917]">Next exact alarm</div>
                <p className="mt-0.5 text-[11px] text-[#585D59] tabular-nums">
                  {formatDeadline(nextReminder.triggerAtMs, nowMs)} · {nextReminder.task.title}
                </p>
              </div>
            </div>
          )}

          {showForm && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3 rounded-xl border border-[#C8D7D2] bg-white p-3.5"
            >
              <div>
                <label htmlFor="task-title-input" className="block text-[11px] font-medium text-[#171917]">
                  Title
                </label>
                <input
                  id="task-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="e.g. Submit physics lab"
                  className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2.5 py-1.5 text-xs text-[#171917] focus:border-[#235347] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="task-notes-input" className="block text-[11px] font-medium text-[#171917]">
                  Notes (optional)
                </label>
                <textarea
                  id="task-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Context or steps"
                  className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2.5 py-1.5 text-xs text-[#171917] focus:border-[#235347] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <label htmlFor="task-deadline-input" className="block text-[11px] font-medium text-[#171917]">
                    Deadline
                  </label>
                  <input
                    id="task-deadline-input"
                    type="datetime-local"
                    value={deadlineInput}
                    onChange={(e) => setDeadlineInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2.5 py-1.5 text-xs text-[#171917] tabular-nums focus:border-[#235347] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="task-priority-select" className="block text-[11px] font-medium text-[#171917]">
                    Priority
                  </label>
                  <select
                    id="task-priority-select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2 py-1.5 text-xs text-[#171917] focus:border-[#235347] focus:bg-white focus:outline-none"
                  >
                    <option value={TaskPriority.HIGH}>High</option>
                    <option value={TaskPriority.MEDIUM}>Medium</option>
                    <option value={TaskPriority.LOW}>Low</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="task-estimate-input" className="block text-[11px] font-medium text-[#171917]">
                    Estimate (min)
                  </label>
                  <input
                    id="task-estimate-input"
                    type="number"
                    min={5}
                    max={480}
                    value={estimateMinutes}
                    onChange={(e) => setEstimateMinutes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2.5 py-1.5 text-xs text-[#171917] tabular-nums focus:border-[#235347] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="task-repeat-select" className="block text-[11px] font-medium text-[#171917]">
                    Repeat
                  </label>
                  <select
                    id="task-repeat-select"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as TaskRepeat)}
                    className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2 py-1.5 text-xs text-[#171917] focus:border-[#235347] focus:bg-white focus:outline-none"
                  >
                    {Object.values(TaskRepeat).map((r) => (
                      <option key={r} value={r}>
                        {REPEAT_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="task-lead-select" className="block text-[11px] font-medium text-[#171917]">
                    Remind before
                  </label>
                  <select
                    id="task-lead-select"
                    value={reminderLeadMinutes}
                    onChange={(e) => setReminderLeadMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] px-2 py-1.5 text-xs text-[#171917] tabular-nums focus:border-[#235347] focus:bg-white focus:outline-none"
                  >
                    {REMINDER_LEADS.map((m) => (
                      <option key={m} value={m}>
                        {m === 0 ? 'At deadline' : `${m}m before`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {formError && (
                <p className="text-[11px] font-medium text-[#A62E2E]" role="alert">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-[#235347] py-2 text-xs font-medium text-white hover:bg-[#1B4238]"
              >
                Save task
              </button>
            </form>
          )}

          {openTasks.length === 0 ? (
            <div className="rounded-xl border border-[#E2E4DF] bg-white p-4 text-center text-xs text-[#585D59]">
              No open tasks. Tap New task to add one with a deadline and reminder.
            </div>
          ) : (
            <div className="divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-white">
              {openTasks.map((task) => {
                const overdue = task.deadlineMs < nowMs;
                const reminderAt = task.deadlineMs - task.reminderLeadMinutes * 60_000;
                return (
                  <div key={task.id} className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onCompleteTask(task.id)}
                        aria-label={`Complete ${task.title}`}
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#C8CCC4] bg-white text-transparent transition-colors hover:border-[#235347] hover:text-[#235347]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#171917]">{task.title}</div>
                        <div
                          className={`mt-0.5 text-[11px] tabular-nums ${
                            overdue ? 'font-medium text-[#A62E2E]' : 'text-[#585D59]'
                          }`}
                        >
                          {formatDeadline(task.deadlineMs, nowMs)} · {task.priority.toLowerCase()} ·{' '}
                          {task.estimateMinutes}m
                          {task.repeat !== TaskRepeat.NONE ? ` · ${REPEAT_LABELS[task.repeat]}` : ''}
                        </div>
                        {task.notes && (
                          <p className="mt-1 text-[11px] leading-snug text-[#585D59]">
                            {task.notes}
                          </p>
                        )}
                        <div className="mt-1 text-[10px] text-[#727772] tabular-nums">
                          Reminder: {task.reminderLeadMinutes === 0 ? 'at deadline' : `${task.reminderLeadMinutes}m before`} ({formatTimeShort(reminderAt)})
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="p-1 text-[#8A8F89] hover:text-[#A62E2E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {doneTasks.length > 0 && (
            <div>
              <div className="text-[11px] font-medium text-[#585D59]">
                Completed ({doneTasks.length})
              </div>
              <div className="mt-1.5 divide-y divide-[#EEEEEA] rounded-xl border border-[#E2E4DF] bg-[#FAFAF8]">
                {doneTasks.map((task) => (
                  <div key={task.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <span className="text-xs text-[#585D59] line-through">{task.title}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Delete completed task ${task.title}`}
                      className="p-1 text-[#8A8F89] hover:text-[#A62E2E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {focusBlocks.map((block) => {
            const isActiveNow = activeFocusId === block.id;
            const startVal = `${pad2(block.startHour)}:${pad2(block.startMinute)}`;
            const endVal = `${pad2(block.endHour)}:${pad2(block.endMinute)}`;

            return (
              <div
                key={block.id}
                className={`rounded-xl border bg-white p-3.5 ${
                  isActiveNow ? 'border-[#235347]' : 'border-[#E2E4DF]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#171917]">
                      <span>{block.label}</span>
                      {isActiveNow && (
                        <span className="text-[10px] font-medium text-[#235347]">· Active now</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#585D59] tabular-nums">
                      {startVal}–{endVal} · escalates {block.escalatedPackages.length} app
                      {block.escalatedPackages.length === 1 ? '' : 's'} to Shifu
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={block.enabled}
                    aria-label={`Toggle ${block.label}`}
                    onClick={() => onUpdateFocusBlock({ ...block, enabled: !block.enabled })}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                      block.enabled ? 'bg-[#235347]' : 'bg-[#C8CCC4]'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                        block.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>
                </div>

                {block.enabled && (
                  <div className="mt-3 space-y-2.5 border-t border-[#EEEEEA] pt-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor={`focus-start-${block.id}`}
                          className="block text-[10px] text-[#585D59]"
                        >
                          Start
                        </label>
                        <input
                          id={`focus-start-${block.id}`}
                          type="time"
                          value={startVal}
                          onChange={(e) => {
                            const [h, m] = e.target.value.split(':').map(Number);
                            if (Number.isFinite(h) && Number.isFinite(m)) {
                              onUpdateFocusBlock({ ...block, startHour: h, startMinute: m });
                            }
                          }}
                          className="mt-0.5 w-full rounded-md border border-[#E2E4DF] bg-[#F6F6F3] px-2 py-1 text-[11px] tabular-nums focus:border-[#235347] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`focus-end-${block.id}`}
                          className="block text-[10px] text-[#585D59]"
                        >
                          End
                        </label>
                        <input
                          id={`focus-end-${block.id}`}
                          type="time"
                          value={endVal}
                          onChange={(e) => {
                            const [h, m] = e.target.value.split(':').map(Number);
                            if (Number.isFinite(h) && Number.isFinite(m)) {
                              onUpdateFocusBlock({ ...block, endHour: h, endMinute: m });
                            }
                          }}
                          className="mt-0.5 w-full rounded-md border border-[#E2E4DF] bg-[#F6F6F3] px-2 py-1 text-[11px] tabular-nums focus:border-[#235347] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex gap-1">
                      {DAY_LABELS.map((dLabel, idx) => {
                        const on = block.daysOfWeek.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              const next = on
                                ? block.daysOfWeek.filter((d) => d !== idx)
                                : [...block.daysOfWeek, idx].sort();
                              onUpdateFocusBlock({ ...block, daysOfWeek: next });
                            }}
                            className={`flex-1 rounded py-1 text-[10px] font-medium transition-colors ${
                              on
                                ? 'bg-[#235347] text-white'
                                : 'bg-[#F6F6F3] text-[#585D59] hover:text-[#171917]'
                            }`}
                          >
                            {dLabel}
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label
                        htmlFor={`focus-cal-${block.id}`}
                        className="block text-[10px] text-[#585D59]"
                      >
                        Or trigger on calendar event containing
                      </label>
                      <input
                        id={`focus-cal-${block.id}`}
                        type="text"
                        value={block.calendarTitleMatch ?? ''}
                        onChange={(e) =>
                          onUpdateFocusBlock({
                            ...block,
                            calendarTitleMatch: e.target.value.trim() ? e.target.value : null,
                          })
                        }
                        placeholder="e.g. seminar, deep work"
                        className="mt-0.5 w-full rounded-md border border-[#E2E4DF] bg-[#F6F6F3] px-2 py-1 text-[11px] focus:border-[#235347] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="text-[10px] text-[#585D59]">Apps escalated to Shifu</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {controllableApps.map((app) => {
                          const selected = block.escalatedPackages.includes(app.packageName);
                          return (
                            <button
                              key={app.packageName}
                              type="button"
                              onClick={() => {
                                const next = selected
                                  ? block.escalatedPackages.filter((p) => p !== app.packageName)
                                  : [...block.escalatedPackages, app.packageName];
                                onUpdateFocusBlock({ ...block, escalatedPackages: next });
                              }}
                              className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                                selected
                                  ? 'border-[#235347] bg-[#E8F0ED] text-[#173A31]'
                                  : 'border-[#E2E4DF] bg-white text-[#585D59] hover:text-[#171917]'
                              }`}
                            >
                              {app.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
