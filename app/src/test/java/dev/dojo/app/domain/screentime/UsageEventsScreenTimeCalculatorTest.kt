package dev.dojo.app.domain.screentime

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

class UsageEventsScreenTimeCalculatorTest {
    private val zone = ZoneId.of("UTC")

    private fun ms(y: Int, m: Int, d: Int, h: Int, min: Int, sec: Int = 0): Long =
        LocalDateTime.of(y, m, d, h, min, sec).atZone(zone).toInstant().toEpochMilli()

    @Test
    fun pairsResumedAndPausedAndIgnoresOrphanPause() {
        val t0 = ms(2027, 1, 10, 10, 0)
        val totals = UsageEventsScreenTimeCalculator.computeDailyTotals(
            events = listOf(
                RawUsageEvent("com.instagram.android", ScreenEventType.PAUSED, t0),
                RawUsageEvent("com.instagram.android", ScreenEventType.RESUMED, t0 + 10_000),
                RawUsageEvent("com.instagram.android", ScreenEventType.PAUSED, t0 + 130_000),
                RawUsageEvent("com.google.android.youtube", ScreenEventType.RESUMED, t0 + 200_000),
                RawUsageEvent("com.google.android.youtube", ScreenEventType.SCREEN_OFF, t0 + 500_000),
            ),
            windowEndMs = t0 + 600_000,
            zoneId = zone,
        )
        assertEquals(120_000L, totals.first { it.packageName == "com.instagram.android" }.durationMs)
        assertEquals(300_000L, totals.first { it.packageName == "com.google.android.youtube" }.durationMs)
    }

    @Test
    fun splitsSessionCrossingMidnight() {
        val start = ms(2027, 1, 10, 23, 55)
        val end = ms(2027, 1, 11, 0, 10)
        val totals = UsageEventsScreenTimeCalculator.computeDailyTotals(
            events = listOf(
                RawUsageEvent("com.strava", ScreenEventType.RESUMED, start),
                RawUsageEvent("com.strava", ScreenEventType.PAUSED, end),
            ),
            windowEndMs = end + 1_000,
            zoneId = zone,
        )
        assertEquals(5 * 60_000L, totals.first { it.dateKey == "2027-01-10" }.durationMs)
        assertEquals(10 * 60_000L, totals.first { it.dateKey == "2027-01-11" }.durationMs)
    }
}
