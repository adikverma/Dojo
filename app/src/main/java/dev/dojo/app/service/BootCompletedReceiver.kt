package dev.dojo.app.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import dev.dojo.app.DojoApplication
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (
            intent.action != Intent.ACTION_BOOT_COMPLETED &&
            intent.action != Intent.ACTION_LOCKED_BOOT_COMPLETED
        ) {
            return
        }

        val app = context.applicationContext as? DojoApplication ?: return
        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                runCatching {
                    val enabled = app.preferences.monitoringEnabled.first()
                    if (enabled) {
                        ContextCompat.startForegroundService(
                            context,
                            Intent(context, MonitoringService::class.java),
                        )
                    }

                    val scheduler = TaskReminderScheduler(context)
                    val mHour = app.preferences.morningHour.first()
                    val mMin = app.preferences.morningMinute.first()
                    val eHour = app.preferences.eveningHour.first()
                    val eMin = app.preferences.eveningMinute.first()
                    scheduler.scheduleDailyPlan(mHour, mMin, isMorning = true)
                    scheduler.scheduleDailyPlan(eHour, eMin, isMorning = false)
                    scheduler.refreshNextTaskReminderFromDb(app)
                }
            } finally {
                pendingResult.finish()
            }
        }
    }
}
