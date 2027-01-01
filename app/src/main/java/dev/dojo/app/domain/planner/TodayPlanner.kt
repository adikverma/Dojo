package dev.dojo.app.domain.planner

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

data class BusyInterval(val startMs: Long, val endMs: Long, val title: String)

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

    fun activeFocusLabels(
        rules: List<FocusRule>,
        activeCalendarTitles: List<String>,
        nowMs: Long,
        zoneId: ZoneId = ZoneId.systemDefault(),
    ): List<String> {
        val dt = Instant.ofEpochMilli(nowMs).atZone(zoneId)
        val daySun0 = dt.dayOfWeek.value % 7
        val nowMin = dt.hour * 60 + dt.minute

        return rules.filter { rule ->
            if (!rule.enabled) return@filter false
            val matchesTime = daySun0 in rule.daysOfWeek &&
                isMinuteInRange(nowMin, rule.startMinOfDay, rule.endMinOfDay)
            val needle = rule.calendarTitleMatch?.trim()?.lowercase().orEmpty()
            val matchesCal = needle.isNotEmpty() &&
                activeCalendarTitles.any { it.lowercase().contains(needle) }
            matchesTime || matchesCal
        }.map { it.label }
    }

    fun computeFreeGaps(
        busyIntervals: List<BusyInterval>,
        windowStartMs: Long,
        windowEndMs: Long,
        minGapMinutes: Int = 15,
    ): List<FreeGap> {
        if (windowEndMs <= windowStartMs) return emptyList()
        val clamped = busyIntervals
            .mapNotNull { interval ->
                val start = maxOf(interval.startMs, windowStartMs)
                val end = minOf(interval.endMs, windowEndMs)
                if (end > start) start to end else null
            }
            .sortedBy { it.first }

        val merged = mutableListOf<Pair<Long, Long>>()
        for (item in clamped) {
            val prev = merged.lastOrNull()
            if (prev == null || item.first > prev.second) {
                merged += item
            } else {
                merged[merged.lastIndex] = prev.first to maxOf(prev.second, item.second)
            }
        }

        val gaps = mutableListOf<FreeGap>()
        var cursor = windowStartMs
        for ((start, end) in merged) {
            val mins = ((start - cursor) / 60_000L).toInt()
            if (mins >= minGapMinutes) {
                gaps += FreeGap(cursor, start, mins)
            }
            cursor = maxOf(cursor, end)
        }
        val tailMins = ((windowEndMs - cursor) / 60_000L).toInt()
        if (tailMins >= minGapMinutes) {
            gaps += FreeGap(cursor, windowEndMs, tailMins)
        }
        return gaps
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
