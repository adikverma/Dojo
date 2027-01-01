import type { AndroidProjectFile } from './buildFiles';

export const PHASE2_ANDROID_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/dev/dojo/app/domain/screentime/UsageEventsScreenTimeCalculator.kt',
    group: 'Domain & Tests',
    purpose: 'Phase 2 pure Kotlin calculator pairing ACTIVITY_RESUMED and ACTIVITY_PAUSED events (never aggregate UsageStats totals) and splitting across local midnight.',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.screentime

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
`,
  },
  {
    path: 'app/src/test/java/dev/dojo/app/domain/screentime/UsageEventsScreenTimeCalculatorTest.kt',
    group: 'Domain & Tests',
    purpose: 'JUnit 4 unit tests for RESUMED/PAUSED pairing, SCREEN_OFF closure, unmatched pauses, and midnight splitting.',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.screentime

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
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/db/Phase2Entities.kt',
    group: 'Data & Workers',
    purpose: 'Room entities persisting daily screen time totals, planned vs actual sessions, daily budgets, and Shifu emergency unlock audit logs.',
    language: 'kotlin',
    content: `package dev.dojo.app.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "daily_screen_time", primaryKeys = ["dateKey", "packageName"])
data class DailyScreenTimeEntity(
    val dateKey: String,
    val packageName: String,
    val durationMs: Long,
    val sessionsCount: Int,
)

@Entity(tableName = "session_history_v2")
data class SessionHistoryV2Entity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateKey: String,
    val packageName: String,
    val appLabel: String,
    val personaName: String,
    val purpose: String,
    val plannedMinutes: Int,
    val actualMinutes: Int,
    val outcome: String, // KEPT | OVERRUN
    val extensionMinutes: Int,
    val extensionReason: String?,
    val startedAtMs: Long,
    val endedAtMs: Long,
)

@Entity(tableName = "emergency_unlocks")
data class EmergencyUnlockEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateKey: String,
    val packageName: String,
    val appLabel: String,
    val sentence: String,
    val unlockedAtMs: Long,
)
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/export/DataExportManager.kt',
    group: 'Data & Workers',
    purpose: 'Exports/imports all Dojo data as a versioned JSON file using Android Storage Access Framework (zero storage permissions, offline).',
    language: 'kotlin',
    content: `package dev.dojo.app.data.export

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject

/**
 * Use with ActivityResultContracts.CreateDocument("application/json") for export
 * and ActivityResultContracts.OpenDocument() for import.
 * No WRITE_EXTERNAL_STORAGE / READ_EXTERNAL_STORAGE needed.
 */
object DataExportManager {
    const val SCHEMA_VERSION = 2

    fun writeJsonToUri(context: Context, uri: Uri, payload: JSONObject): Result<Unit> = runCatching {
        context.contentResolver.openOutputStream(uri)?.use { stream ->
            stream.write(payload.toString(2).toByteArray(Charsets.UTF_8))
        } ?: error("Could not open destination file.")
    }

    fun readAndValidateJsonFromUri(context: Context, uri: Uri): Result<JSONObject> = runCatching {
        val raw = context.contentResolver.openInputStream(uri)?.use { stream ->
            stream.bufferedReader(Charsets.UTF_8).readText()
        } ?: error("Could not read selected file.")

        val obj = JSONObject(raw)
        val version = obj.optInt("schemaVersion", -1)
        require(version == SCHEMA_VERSION) {
            "Unsupported backup schema version ($version). Expected $SCHEMA_VERSION."
        }
        require(obj.has("managedApps") && obj.get("managedApps") is JSONArray) {
            "Backup file is missing managedApps."
        }
        require(obj.has("dailyScreenTime") && obj.get("dailyScreenTime") is JSONArray) {
            "Backup file is missing dailyScreenTime."
        }
        obj
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/ui/overlay/ShifuCooldownOverlayContent.kt',
    group: 'Compose UI',
    purpose: 'Shifu 15-minute cooldown overlay with exact commitment sentence input, 30-second countdown, and max 2 emergency unlocks/day.',
    language: 'kotlin',
    content: `package dev.dojo.app.ui.overlay

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

const val SHIFU_COMMITMENT_SENTENCE =
    "I am choosing to bypass Shifu for a genuine urgent need."
const val EMERGENCY_UNLOCK_MAX_PER_DAY = 2

@Composable
fun ShifuCooldownOverlayContent(
    appLabel: String,
    remainingLabel: String,
    unlocksUsedToday: Int,
    onFocusChanged: (Boolean) -> Unit,
    onGoHome: () -> Unit,
    onEmergencyUnlock: (sentence: String) -> Unit,
) {
    var showUnlockFlow by remember { mutableStateOf(false) }
    var typedSentence by remember { mutableStateOf("") }
    var secondsLeft by remember { mutableIntStateOf(30) }
    val remainingUnlocks = (EMERGENCY_UNLOCK_MAX_PER_DAY - unlocksUsedToday).coerceAtLeast(0)
    val sentenceMatches = typedSentence.trim().equals(SHIFU_COMMITMENT_SENTENCE, ignoreCase = true)

    LaunchedEffect(showUnlockFlow, sentenceMatches) {
        if (showUnlockFlow && sentenceMatches && secondsLeft > 0) {
            while (secondsLeft > 0) {
                delay(1_000L)
                secondsLeft -= 1
            }
        } else if (!sentenceMatches) {
            secondsLeft = 30
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Shifu · Strict", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(10.dp))
        Text(
            "Still on cooldown ($remainingLabel left). Your next task is waiting.",
            style = MaterialTheme.typography.headlineSmall,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            "$appLabel is resting for 15 minutes. Emergency unlocks left today: $remainingUnlocks of $EMERGENCY_UNLOCK_MAX_PER_DAY.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        if (showUnlockFlow && remainingUnlocks > 0) {
            Spacer(Modifier.height(20.dp))
            Text("Type this exact sentence:", style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.height(6.dp))
            Text(SHIFU_COMMITMENT_SENTENCE, style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = typedSentence,
                onValueChange = { typedSentence = it },
                label = { Text("Commitment sentence") },
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { onFocusChanged(it.isFocused) },
            )
            Spacer(Modifier.height(12.dp))
            if (sentenceMatches && secondsLeft > 0) {
                Text(
                    "Wait \${secondsLeft}s before unlocking...",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            Spacer(Modifier.height(12.dp))
            OutlinedButton(
                onClick = { onEmergencyUnlock(typedSentence.trim()) },
                enabled = sentenceMatches && secondsLeft == 0,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(if (secondsLeft > 0) "Unlock (\${secondsLeft}s)" else "Confirm emergency unlock")
            }
        }

        Spacer(Modifier.height(24.dp))
        Button(onClick = onGoHome, modifier = Modifier.fillMaxWidth()) {
            Text("Go Home")
        }
        if (!showUnlockFlow && remainingUnlocks > 0) {
            Spacer(Modifier.height(10.dp))
            OutlinedButton(
                onClick = { showUnlockFlow = true; onFocusChanged(true) },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Emergency unlock ($remainingUnlocks left today)")
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/ui/history/HistoryScreen.kt',
    group: 'Compose UI',
    purpose: 'Phase 2 History screen skeleton showing Today and Last 7 days per app, planned vs actual, kept/overrun, extensions, and emergency unlocks.',
    language: 'kotlin',
    content: `package dev.dojo.app.ui.history

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.dojo.app.data.db.DailyScreenTimeEntity
import dev.dojo.app.data.db.EmergencyUnlockEntity
import dev.dojo.app.data.db.SessionHistoryV2Entity

@Composable
fun HistoryScreen(
    dailyTotals: List<DailyScreenTimeEntity>,
    sessions: List<SessionHistoryV2Entity>,
    emergencyUnlocks: List<EmergencyUnlockEntity>,
) {
    val keptCount = sessions.count { it.outcome == "KEPT" }
    val overrunCount = sessions.count { it.outcome == "OVERRUN" }

    LazyColumn(modifier = Modifier.fillMaxWidth()) {
        item {
            Text("History", style = MaterialTheme.typography.headlineSmall)
            Spacer(Modifier.height(4.dp))
            Text(
                "Computed from RESUMED/PAUSED events · $keptCount kept · $overrunCount overrun",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(16.dp))
            Text("Daily screen time (saved in Room)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(8.dp))
        }
        items(dailyTotals) { row ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column {
                    Text(row.packageName, style = MaterialTheme.typography.bodyMedium)
                    Text(row.dateKey, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text("\${row.durationMs / 60_000L}m", style = MaterialTheme.typography.bodyMedium)
            }
            HorizontalDivider()
        }
        item {
            Spacer(Modifier.height(20.dp))
            Text("Sessions (planned vs actual)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(8.dp))
        }
        items(sessions) { s ->
            Column(modifier = Modifier.padding(vertical = 8.dp)) {
                Text("\${s.appLabel} · \${s.outcome}", style = MaterialTheme.typography.bodyMedium)
                Text(
                    "Planned \${s.plannedMinutes}m vs Actual \${s.actualMinutes}m · \${s.purpose}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (s.extensionMinutes > 0) {
                    Text(
                        "Extended +\${s.extensionMinutes}m: \${s.extensionReason.orEmpty()}",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            HorizontalDivider()
        }
        if (emergencyUnlocks.isNotEmpty()) {
            item {
                Spacer(Modifier.height(20.dp))
                Text("Emergency unlocks logged", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(8.dp))
            }
            items(emergencyUnlocks) { u ->
                Column(modifier = Modifier.padding(vertical = 8.dp)) {
                    Text("\${u.appLabel} · \${u.dateKey}", style = MaterialTheme.typography.bodyMedium)
                    Text(u.sentence, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                HorizontalDivider()
            }
        }
    }
}
`,
  },
];
