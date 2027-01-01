package dev.dojo.app.service

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import dev.dojo.app.domain.screentime.DailyAppScreenTime
import dev.dojo.app.domain.screentime.RawUsageEvent
import dev.dojo.app.domain.screentime.ScreenEventType
import dev.dojo.app.domain.screentime.UsageEventsScreenTimeCalculator
import java.time.LocalDate
import java.time.ZoneId

class UsageEventsReader(context: Context) {
    private val usageStatsManager =
        context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager

    data class ForegroundResult(
        val packageName: String?,
        val newCursorMs: Long,
    )

    /** Reads only delta events since [sinceMs] to keep CPU and battery minimal. */
    fun pollForegroundChange(sinceMs: Long, nowMs: Long): ForegroundResult {
        val manager = usageStatsManager ?: return ForegroundResult(null, nowMs)
        val start = if (sinceMs in 1 until nowMs) sinceMs else (nowMs - 5_000L).coerceAtLeast(0L)
        return runCatching {
            val events = manager.queryEvents(start, nowMs)
            val event = UsageEvents.Event()
            var latestForeground: String? = null
            var latestTime = start
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED) {
                    if (event.timeStamp >= latestTime) {
                        latestTime = event.timeStamp
                        latestForeground = event.packageName
                    }
                }
            }
            ForegroundResult(latestForeground, nowMs)
        }.getOrElse {
            ForegroundResult(null, nowMs)
        }
    }

    /** Computes screen time for the last [daysBack] days directly from raw RESUMED/PAUSED/SCREEN_OFF events. */
    fun computeRecentScreenTime(daysBack: Int = 7): List<DailyAppScreenTime> {
        val manager = usageStatsManager ?: return emptyList()
        val zone = ZoneId.systemDefault()
        val nowMs = System.currentTimeMillis()
        val startMs = LocalDate.now(zone)
            .minusDays((daysBack - 1).coerceAtLeast(0).toLong())
            .atStartOfDay(zone)
            .toInstant()
            .toEpochMilli()

        return runCatching {
            val events = manager.queryEvents(startMs, nowMs)
            val ev = UsageEvents.Event()
            val raw = mutableListOf<RawUsageEvent>()
            while (events.hasNextEvent()) {
                events.getNextEvent(ev)
                val type = when (ev.eventType) {
                    UsageEvents.Event.ACTIVITY_RESUMED -> ScreenEventType.RESUMED
                    UsageEvents.Event.ACTIVITY_PAUSED,
                    UsageEvents.Event.ACTIVITY_STOPPED -> ScreenEventType.PAUSED
                    UsageEvents.Event.SCREEN_NON_INTERACTIVE,
                    UsageEvents.Event.KEYGUARD_SHOWN -> ScreenEventType.SCREEN_OFF
                    else -> null
                } ?: continue
                val pkg = ev.packageName ?: if (type == ScreenEventType.SCREEN_OFF) "system" else continue
                raw += RawUsageEvent(pkg, type, ev.timeStamp)
            }
            UsageEventsScreenTimeCalculator.computeDailyTotals(raw, nowMs, zone)
        }.getOrDefault(emptyList())
    }

    /** Calculated on-demand when check-in overlay opens or daily budget is checked. */
    fun todayUsageMinutes(packageName: String): Int {
        val todayKey = LocalDate.now().toString()
        val totalMs = computeRecentScreenTime(daysBack = 1)
            .firstOrNull { it.dateKey == todayKey && it.packageName == packageName }
            ?.durationMs ?: 0L
        return (totalMs / 60_000L).toInt()
    }
}
