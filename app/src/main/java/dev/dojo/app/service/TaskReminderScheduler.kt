package dev.dojo.app.service

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import dev.dojo.app.DojoApplication
import dev.dojo.app.domain.planner.TodayPlanner
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import java.util.Calendar

class TaskReminderScheduler(private val context: Context) {
    private val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    fun canScheduleExact(): Boolean = alarmManager.canScheduleExactAlarms()

    /** Battery rule: schedule only the single next task reminder. */
    fun scheduleNextTaskReminder(taskId: String, title: String, triggerAtMs: Long) {
        cancelTaskReminder()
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

    fun cancelTaskReminder() {
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            action = ACTION_TASK_REMINDER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQ_TASK,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
        )
        if (pi != null) {
            runCatching { alarmManager.cancel(pi) }
        }
    }

    suspend fun refreshNextTaskReminderFromDb(app: DojoApplication) {
        val tasks = app.database.dao().getAllTasks().map { it.toDomain() }
        val next = TodayPlanner.nextReminder(tasks, System.currentTimeMillis())
        if (next != null) {
            scheduleNextTaskReminder(next.first.id, next.first.title, next.second)
        } else {
            cancelTaskReminder()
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
        val nm = context.getSystemService(NotificationManager::class.java)
        if (nm != null) {
            val n = NotificationCompat.Builder(context, DojoApplication.CHANNEL_NUDGE)
                .setSmallIcon(android.R.drawable.ic_menu_compass)
                .setContentTitle("Task reminder")
                .setContentText(title)
                .setAutoCancel(true)
                .build()
            runCatching { nm.notify(3100, n) }
        }

        // Schedule only the single next upcoming task reminder after this one fires
        val app = context.applicationContext as? DojoApplication ?: return
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                runCatching { TaskReminderScheduler(context).refreshNextTaskReminderFromDb(app) }
            } finally {
                pendingResult.finish()
            }
        }
    }
}

class DailyPlanReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val isMorning = intent.action == TaskReminderScheduler.ACTION_MORNING
        val nm = context.getSystemService(NotificationManager::class.java)
        if (nm != null) {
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
        }

        val app = context.applicationContext as? DojoApplication ?: return
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                runCatching {
                    val hour = if (isMorning) app.preferences.morningHour.first() else app.preferences.eveningHour.first()
                    val minute = if (isMorning) app.preferences.morningMinute.first() else app.preferences.eveningMinute.first()
                    TaskReminderScheduler(context).scheduleDailyPlan(hour, minute, isMorning)
                }
            } finally {
                pendingResult.finish()
            }
        }
    }
}
