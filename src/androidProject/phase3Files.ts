import type { AndroidProjectFile } from './buildFiles';

export const PHASE3_ANDROID_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/dev/dojo/app/data/calendar/CalendarReader.kt',
    group: 'Data & Workers',
    purpose: 'Read-only CalendarContract.Instances query reading synced Google Calendar events locally (zero network, zero WRITE_CALENDAR).',
    language: 'kotlin',
    content: `package dev.dojo.app.data.calendar

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CalendarContract
import androidx.core.content.ContextCompat

data class SyncedCalendarEvent(
    val id: String,
    val title: String,
    val calendarName: String,
    val startMs: Long,
    val endMs: Long,
)

class CalendarReader(private val context: Context) {
    fun hasReadPermission(): Boolean = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.READ_CALENDAR,
    ) == PackageManager.PERMISSION_GRANTED

    /** Reads only already-synced calendar instances in [windowStartMs..windowEndMs]. */
    fun readEvents(windowStartMs: Long, windowEndMs: Long): List<SyncedCalendarEvent> {
        if (!hasReadPermission()) return emptyList()
        val builder = CalendarContract.Instances.CONTENT_URI.buildUpon()
        ContentUris.appendId(builder, windowStartMs)
        ContentUris.appendId(builder, windowEndMs)

        val projection = arrayOf(
            CalendarContract.Instances.EVENT_ID,
            CalendarContract.Instances.TITLE,
            CalendarContract.Instances.CALENDAR_DISPLAY_NAME,
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
        )

        return runCatching {
            val events = mutableListOf<SyncedCalendarEvent>()
            context.contentResolver.query(
                builder.build(),
                projection,
                "\${CalendarContract.Instances.ALL_DAY} = 0",
                null,
                "\${CalendarContract.Instances.BEGIN} ASC",
            )?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.EVENT_ID)
                val titleCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.TITLE)
                val calCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.CALENDAR_DISPLAY_NAME)
                val beginCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.BEGIN)
                val endCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.END)
                while (cursor.moveToNext()) {
                    val title = cursor.getString(titleCol).orEmpty().ifBlank { "Untitled event" }
                    val begin = cursor.getLong(beginCol)
                    val end = cursor.getLong(endCol)
                    if (end > begin) {
                        events += SyncedCalendarEvent(
                            id = "\${cursor.getLong(idCol)}-\$begin",
                            title = title,
                            calendarName = cursor.getString(calCol).orEmpty(),
                            startMs = begin,
                            endMs = end,
                        )
                    }
                }
            }
            events
        }.getOrDefault(emptyList())
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/db/Phase3Entities.kt',
    group: 'Data & Workers',
    purpose: 'Room entities for tasks (with repeat & reminder lead time) and focus time blocks (study, work, sleep).',
    language: 'kotlin',
    content: `package dev.dojo.app.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "tasks")
data class TaskEntity(
    @PrimaryKey val id: String,
    val title: String,
    val notes: String,
    val deadlineMs: Long,
    val priority: String, // HIGH | MEDIUM | LOW
    val estimateMinutes: Int,
    val repeatRule: String, // NONE | DAILY | WEEKDAYS | WEEKLY
    val reminderLeadMinutes: Int,
    val completed: Boolean,
)

@Entity(tableName = "focus_blocks")
data class FocusBlockEntity(
    @PrimaryKey val id: String,
    val label: String,
    val kind: String, // STUDY | WORK | SLEEP
    val enabled: Boolean,
    val daysOfWeekCsv: String, // e.g. "1,2,3,4,5"
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int,
    val calendarTitleMatch: String?,
    val escalatedPackagesDelimited: String, // newline-separated
)
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/domain/planner/TodayPlanner.kt',
    group: 'Domain & Tests',
    purpose: 'Pure Kotlin focus escalation resolver, free-gap calculator, and next-task suggestion rules.',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.planner

import dev.dojo.app.domain.persona.Persona
import java.time.Instant
import java.time.ZoneId

enum class TaskPriority(val rank: Int) { HIGH(3), MEDIUM(2), LOW(1) }

data class PlanTask(
    val id: String,
    val title: String,
    val deadlineMs: Long,
    val priority: TaskPriority,
    val estimateMinutes: Int,
    val reminderLeadMinutes: Int,
    val completed: Boolean,
)

data class FocusRule(
    val id: String,
    val label: String,
    val enabled: Boolean,
    val daysOfWeek: Set<Int>, // 0 = Sun .. 6 = Sat
    val startMinOfDay: Int,
    val endMinOfDay: Int,
    val calendarTitleMatch: String?,
    val escalatedPackages: Set<String>,
)

data class FreeGap(val startMs: Long, val endMs: Long, val durationMinutes: Int)

object TodayPlanner {
    fun isMinuteInRange(nowMin: Int, startMin: Int, endMin: Int): Boolean = when {
        startMin == endMin -> false
        startMin < endMin -> nowMin in startMin until endMin
        else -> nowMin >= startMin || nowMin < endMin // Wraps past midnight
    }

    fun resolveEffectivePersona(
        packageName: String,
        basePersona: Persona,
        rules: List<FocusRule>,
        activeCalendarTitles: List<String>,
        nowMs: Long,
        zoneId: ZoneId = ZoneId.systemDefault(),
    ): Persona {
        val dt = Instant.ofEpochMilli(nowMs).atZone(zoneId)
        val daySun0 = dt.dayOfWeek.value % 7
        val nowMin = dt.hour * 60 + dt.minute

        val hit = rules.any { rule ->
            if (!rule.enabled || packageName !in rule.escalatedPackages) return@any false
            val matchesTime = daySun0 in rule.daysOfWeek &&
                isMinuteInRange(nowMin, rule.startMinOfDay, rule.endMinOfDay)
            val needle = rule.calendarTitleMatch?.trim()?.lowercase().orEmpty()
            val matchesCal = needle.isNotEmpty() &&
                activeCalendarTitles.any { it.lowercase().contains(needle) }
            matchesTime || matchesCal
        }
        return if (hit) Persona.SHIFU else basePersona
    }

    fun suggestNextTask(tasks: List<PlanTask>, availableGapMinutes: Int): PlanTask? {
        val open = tasks.filterNot { it.completed }
        if (open.isEmpty()) return null
        val fitting = open.filter { it.estimateMinutes <= availableGapMinutes }
        val pool = fitting.ifEmpty { open }
        return pool.minWithOrNull(
            compareBy<PlanTask>({ it.deadlineMs }, { -it.priority.rank }, { it.estimateMinutes })
        )
    }

    fun nextReminder(tasks: List<PlanTask>, nowMs: Long): Pair<PlanTask, Long>? = tasks
        .filterNot { it.completed }
        .map { it to (it.deadlineMs - it.reminderLeadMinutes * 60_000L) }
        .filter { (_, triggerMs) -> triggerMs > nowMs }
        .minByOrNull { (_, triggerMs) -> triggerMs }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/TaskReminderScheduler.kt',
    group: 'Monitoring Service',
    purpose: 'Exact-alarm AlarmManager scheduler that schedules ONLY the single next upcoming task reminder plus morning/evening check-ins.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import android.app.NotificationManager
import dev.dojo.app.DojoApplication
import java.util.Calendar

class TaskReminderScheduler(private val context: Context) {
    private val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun canScheduleExact(): Boolean = alarmManager.canScheduleExactAlarms()

    /** Battery rule: schedule only the single next task reminder. */
    fun scheduleNextTaskReminder(taskId: String, title: String, triggerAtMs: Long) {
        if (triggerAtMs <= System.currentTimeMillis()) return
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            action = ACTION_TASK_REMINDER
            putExtra(EXTRA_TITLE, title)
            putExtra(EXTRA_TASK_ID, taskId)
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQ_TASK,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        runCatching {
            if (canScheduleExact()) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi)
            }
        }
    }

    fun scheduleDailyPlan(hour: Int, minute: Int, isMorning: Boolean) {
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        val intent = Intent(context, DailyPlanReceiver::class.java).apply {
            action = if (isMorning) ACTION_MORNING else ACTION_EVENING
        }
        val pi = PendingIntent.getBroadcast(
            context,
            if (isMorning) REQ_MORNING else REQ_EVENING,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        runCatching {
            if (canScheduleExact()) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
            }
        }
    }

    companion object {
        const val ACTION_TASK_REMINDER = "dev.dojo.app.ACTION_TASK_REMINDER"
        const val ACTION_MORNING = "dev.dojo.app.ACTION_MORNING_PLAN"
        const val ACTION_EVENING = "dev.dojo.app.ACTION_EVENING_REVIEW"
        const val EXTRA_TITLE = "extra_title"
        const val EXTRA_TASK_ID = "extra_task_id"
        private const val REQ_TASK = 3001
        private const val REQ_MORNING = 3002
        private const val REQ_EVENING = 3003
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val title = intent.getStringExtra(TaskReminderScheduler.EXTRA_TITLE) ?: "Upcoming task"
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val n = NotificationCompat.Builder(context, DojoApplication.CHANNEL_NUDGE)
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle("Task reminder")
            .setContentText(title)
            .setAutoCancel(true)
            .build()
        runCatching { nm.notify(3100, n) }
    }
}

class DailyPlanReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val isMorning = intent.action == TaskReminderScheduler.ACTION_MORNING
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        val n = NotificationCompat.Builder(context, DojoApplication.CHANNEL_NUDGE)
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle(if (isMorning) "Sensei's plan for today" else "Evening review")
            .setContentText(
                if (isMorning) "Open Dojo to review today's events, free gaps, and suggested next task."
                else "Review what you completed and reset cleanly for tomorrow."
            )
            .setAutoCancel(true)
            .build()
        runCatching { nm.notify(if (isMorning) 3101 else 3102, n) }
        // Reschedule next day's single occurrence
        TaskReminderScheduler(context).scheduleDailyPlan(
            hour = if (isMorning) 8 else 21,
            minute = 0,
            isMorning = isMorning,
        )
    }
}
`,
  },
  {
    path: 'app/src/test/java/dev/dojo/app/TodayPlannerTest.kt',
    group: 'Domain & Tests',
    purpose: 'JUnit 4 unit tests covering focus-time midnight wrapping, Shifu escalation, task suggestion, and single next reminder.',
    language: 'kotlin',
    content: `package dev.dojo.app

import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.planner.FocusRule
import dev.dojo.app.domain.planner.PlanTask
import dev.dojo.app.domain.planner.TaskPriority
import dev.dojo.app.domain.planner.TodayPlanner
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

class TodayPlannerTest {
    @Test
    fun sleepWindowWrapsPastMidnight() {
        val start = 22 * 60 + 30
        val end = 6 * 60 + 30
        assertTrue(TodayPlanner.isMinuteInRange(23 * 60, start, end))
        assertTrue(TodayPlanner.isMinuteInRange(2 * 60, start, end))
        assertFalse(TodayPlanner.isMinuteInRange(12 * 60, start, end))
    }

    @Test
    fun activeFocusEscalatesSelectedAppToShifuWithoutMutatingBase() {
        val zone = ZoneId.of("UTC")
        val nowMs = LocalDateTime.of(2027, 1, 4, 10, 0).atZone(zone).toInstant().toEpochMilli() // Monday 10:00
        val rule = FocusRule(
            id = "study",
            label = "Study",
            enabled = true,
            daysOfWeek = setOf(1, 2, 3, 4, 5),
            startMinOfDay = 9 * 60,
            endMinOfDay = 12 * 60,
            calendarTitleMatch = "seminar",
            escalatedPackages = setOf("com.google.android.youtube"),
        )
        val effective = TodayPlanner.resolveEffectivePersona(
            packageName = "com.google.android.youtube",
            basePersona = Persona.SENPAI,
            rules = listOf(rule),
            activeCalendarTitles = emptyList(),
            nowMs = nowMs,
            zoneId = zone,
        )
        assertEquals(Persona.SHIFU, effective)
    }

    @Test
    fun suggestNextTaskPrefersTaskFittingGapThenDeadlineAndPriority() {
        val tasks = listOf(
            PlanTask("long", "Long writeup", 1_000L, TaskPriority.HIGH, 90, 15, false),
            PlanTask("fit", "Quick review", 2_000L, TaskPriority.MEDIUM, 25, 10, false),
        )
        assertEquals("fit", TodayPlanner.suggestNextTask(tasks, availableGapMinutes = 30)?.id)
    }

    @Test
    fun nextReminderPicksOnlyEarliestUpcomingTrigger() {
        val tasks = listOf(
            PlanTask("later", "Later", 10_000_000L, TaskPriority.HIGH, 20, 15, false),
            PlanTask("soon", "Soon", 5_000_000L, TaskPriority.LOW, 10, 30, false),
        )
        val next = TodayPlanner.nextReminder(tasks, nowMs = 1_000_000L)
        assertEquals("soon", next?.first?.id)
        assertEquals(5_000_000L - 30 * 60_000L, next?.second)
    }
}
`,
  },
];
