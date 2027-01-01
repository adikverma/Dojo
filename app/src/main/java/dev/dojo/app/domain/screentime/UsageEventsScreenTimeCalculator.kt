package dev.dojo.app.domain.screentime

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

enum class ScreenEventType { RESUMED, PAUSED, SCREEN_OFF }

data class RawUsageEvent(
    val packageName: String,
    val eventType: ScreenEventType,
    val timestampMs: Long,
)

data class DailyAppScreenTime(
    val dateKey: String, // YYYY-MM-DD local date
    val packageName: String,
    val durationMs: Long,
    val sessionsCount: Int,
)

object UsageEventsScreenTimeCalculator {
    fun computeDailyTotals(
        events: List<RawUsageEvent>,
        windowEndMs: Long,
        zoneId: ZoneId = ZoneId.systemDefault(),
    ): List<DailyAppScreenTime> {
        val sorted = events.filter { it.timestampMs <= windowEndMs }.sortedBy { it.timestampMs }
        val openResumes = mutableMapOf<String, Long>()
        val buckets = mutableMapOf<String, DailyAppScreenTime>()

        fun addInterval(pkg: String, startMs: Long, endMs: Long) {
            if (endMs <= startMs) return
            var cursor = startMs
            var firstSlice = true
            while (cursor < endMs) {
                val date: LocalDate = Instant.ofEpochMilli(cursor).atZone(zoneId).toLocalDate()
                val nextMidnight = date.plusDays(1).atStartOfDay(zoneId).toInstant().toEpochMilli()
                val sliceEnd = minOf(endMs, nextMidnight)
                val dateKey = date.toString()
                val mapKey = "$dateKey::$pkg"
                val prev = buckets[mapKey]
                buckets[mapKey] = if (prev != null) {
                    prev.copy(
                        durationMs = prev.durationMs + (sliceEnd - cursor),
                        sessionsCount = prev.sessionsCount + if (firstSlice) 1 else 0,
                    )
                } else {
                    DailyAppScreenTime(
                        dateKey = dateKey,
                        packageName = pkg,
                        durationMs = sliceEnd - cursor,
                        sessionsCount = if (firstSlice) 1 else 0,
                    )
                }
                cursor = sliceEnd
                firstSlice = false
            }
        }

        for (ev in sorted) {
            when (ev.eventType) {
                ScreenEventType.SCREEN_OFF -> {
                    openResumes.forEach { (pkg, start) -> addInterval(pkg, start, ev.timestampMs) }
                    openResumes.clear()
                }
                ScreenEventType.RESUMED -> {
                    openResumes[ev.packageName]?.let { prior -> addInterval(ev.packageName, prior, ev.timestampMs) }
                    openResumes[ev.packageName] = ev.timestampMs
                }
                ScreenEventType.PAUSED -> {
                    openResumes.remove(ev.packageName)?.let { start -> addInterval(ev.packageName, start, ev.timestampMs) }
                }
            }
        }

        // Cap any still-resumed app at windowEndMs
        openResumes.forEach { (pkg, start) -> addInterval(pkg, start, windowEndMs) }

        return buckets.values.sortedWith(compareBy({ it.dateKey }, { -it.durationMs }))
    }
}
