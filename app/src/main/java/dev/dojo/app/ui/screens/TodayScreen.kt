package dev.dojo.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.dojo.app.data.calendar.SyncedCalendarEvent
import dev.dojo.app.data.db.ActiveSessionEntity
import dev.dojo.app.data.db.DailyScreenTimeEntity
import dev.dojo.app.domain.planner.FreeGap
import dev.dojo.app.domain.planner.PlanTask
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
fun TodayScreen(
    monitoringEnabled: Boolean,
    onToggleMonitoring: (Boolean) -> Unit,
    activeSession: ActiveSessionEntity?,
    activeFocusLabels: List<String>,
    todayScreenTime: List<DailyScreenTimeEntity>,
    calendarEvents: List<SyncedCalendarEvent>,
    hasCalendarPermission: Boolean,
    freeGaps: List<FreeGap>,
    suggestedTask: PlanTask?,
    accessibilityConnected: Boolean,
    accessibilityPausedForPayments: Boolean,
    detectedScreenLabel: String?,
    onPauseForPayments: () -> Unit,
    onOpenInspector: () -> Unit,
) {
    val timeFmt = DateTimeFormatter.ofPattern("HH:mm")
    val zone = ZoneId.systemDefault()
    val todayKey = LocalDate.now(zone).toString()
    val totalTodayMinutes = todayScreenTime
        .filter { it.dateKey == todayKey }
        .sumOf { it.durationMs } / 60_000L

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text("Dojo", style = MaterialTheme.typography.headlineMedium)
            Spacer(Modifier.height(2.dp))
            Text(
                "Offline discipline coach · active only while screen is unlocked.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Monitoring", style = MaterialTheme.typography.titleMedium)
                        Text(
                            if (monitoringEnabled) "Checking foreground apps every 1.5s while unlocked"
                            else "Paused — no overlays or nudges",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(checked = monitoringEnabled, onCheckedChange = onToggleMonitoring)
                }
            }
        }

        if (activeFocusLabels.isNotEmpty()) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(
                            "Active focus block · Shifu escalation",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            activeFocusLabels.joinToString(" · "),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    }
                }
            }
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Active session", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        activeSession?.let {
                            val label = it.appLabel ?: "None"
                            val purpose = it.purpose?.takeIf { p -> p.isNotBlank() }?.let { p -> " · $p" }.orEmpty()
                            "${it.stateName} · $label$purpose"
                        } ?: "IDLE · No controlled app open",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider()
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "Screen time today (from system events): ${totalTodayMinutes}m",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (!detectedScreenLabel.isNullOrBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Detected screen: $detectedScreenLabel",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }
                }
            }
        }

        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        when {
                            accessibilityConnected -> "Screen identifier: Connected (idle polling paused)"
                            accessibilityPausedForPayments -> "Screen identifier: Paused for payments"
                            else -> "Screen identifier: Off (Phase 1–3 polling active)"
                        },
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        if (accessibilityConnected) {
                            OutlinedButton(onClick = onPauseForPayments, modifier = Modifier.weight(1f)) {
                                Text("Pause for payments")
                            }
                        }
                        Button(onClick = onOpenInspector, modifier = Modifier.weight(1f)) {
                            Text("Screen Inspector")
                        }
                    }
                }
            }
        }

        if (suggestedTask != null) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Suggested next task", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.height(4.dp))
                        Text(suggestedTask.title, style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(4.dp))
                        val due = Instant.ofEpochMilli(suggestedTask.deadlineMs).atZone(zone)
                            .format(DateTimeFormatter.ofPattern("EEE HH:mm"))
                        Text(
                            "${suggestedTask.priority.name} · ${suggestedTask.estimateMinutes}m est. · Due $due",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        item {
            Spacer(Modifier.height(4.dp))
            Text("Today's calendar (read-only)", style = MaterialTheme.typography.titleSmall)
        }

        if (!hasCalendarPermission) {
            item {
                Text(
                    "Grant Read Calendar in Health check to see synced Google Calendar events and free gaps locally.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else if (calendarEvents.isEmpty()) {
            item {
                Text(
                    "No remaining calendar events today.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            items(calendarEvents, key = { it.id }) { ev ->
                val start = Instant.ofEpochMilli(ev.startMs).atZone(zone).format(timeFmt)
                val end = Instant.ofEpochMilli(ev.endMs).atZone(zone).format(timeFmt)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(ev.title, style = MaterialTheme.typography.bodyMedium)
                        Text(
                            ev.calendarName,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text("$start–$end", style = MaterialTheme.typography.bodySmall)
                }
                HorizontalDivider()
            }
        }

        if (freeGaps.isNotEmpty()) {
            item {
                Spacer(Modifier.height(4.dp))
                Text("Free gaps today", style = MaterialTheme.typography.titleSmall)
            }
            items(freeGaps) { gap ->
                val start = Instant.ofEpochMilli(gap.startMs).atZone(zone).format(timeFmt)
                val end = Instant.ofEpochMilli(gap.endMs).atZone(zone).format(timeFmt)
                Text(
                    "$start–$end (${gap.durationMinutes}m open)",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(vertical = 2.dp),
                )
            }
        }

        item { Spacer(Modifier.height(16.dp)) }
    }
}
