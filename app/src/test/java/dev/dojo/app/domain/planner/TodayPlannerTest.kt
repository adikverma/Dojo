package dev.dojo.app.domain.planner

import dev.dojo.app.domain.persona.Persona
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
    fun computeFreeGapsMergesOverlaps() {
        val gaps = TodayPlanner.computeFreeGaps(
            busyIntervals = listOf(
                BusyInterval(60 * 60_000L, 120 * 60_000L, "Lecture"),
                BusyInterval(100 * 60_000L, 150 * 60_000L, "Lab"),
            ),
            windowStartMs = 0L,
            windowEndMs = 240 * 60_000L,
            minGapMinutes = 15,
        )
        assertEquals(2, gaps.size)
        assertEquals(60, gaps[0].durationMinutes)
        assertEquals(90, gaps[1].durationMinutes)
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
