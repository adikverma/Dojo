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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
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
    onRefreshScreenTime: () -> Unit,
) {
    val keptCount = sessions.count { it.outcome == "KEPT" }
    val overrunCount = sessions.count { it.outcome == "OVERRUN" }

    LazyColumn(modifier = Modifier.fillMaxWidth()) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("History", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        "From RESUMED/PAUSED events · $keptCount kept · $overrunCount overrun",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedButton(onClick = onRefreshScreenTime) {
                    Text("Recalculate")
                }
            }
            Spacer(Modifier.height(16.dp))
            Text("Daily screen time (last 7 days)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
        }

        if (dailyTotals.isEmpty()) {
            item {
                Text(
                    "No screen time computed yet. Tap Recalculate to scan local UsageEvents.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(vertical = 8.dp),
                )
            }
        } else {
            items(dailyTotals.take(30)) { row ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(row.packageName, style = MaterialTheme.typography.bodyMedium)
                        Text(
                            "${row.dateKey} · ${row.sessionsCount} sessions",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text("${row.durationMs / 60_000L}m", style = MaterialTheme.typography.bodyMedium)
                }
                HorizontalDivider()
            }
        }

        item {
            Spacer(Modifier.height(20.dp))
            Text("Sessions (planned vs actual)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
        }

        if (sessions.isEmpty()) {
            item {
                Text(
                    "No check-in sessions logged yet.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(vertical = 8.dp),
                )
            }
        } else {
            items(sessions, key = { "session-${it.id}" }) { s ->
                Column(modifier = Modifier.padding(vertical = 8.dp)) {
                    Text("${s.appLabel} · ${s.outcome} · ${s.personaName}", style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "Planned ${s.plannedMinutes}m vs Actual ${s.actualMinutes}m · ${s.purpose}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (s.extensionMinutes > 0) {
                        Text(
                            "Extended +${s.extensionMinutes}m: ${s.extensionReason.orEmpty()}",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
                HorizontalDivider()
            }
        }

        if (emergencyUnlocks.isNotEmpty()) {
            item {
                Spacer(Modifier.height(20.dp))
                Text("Emergency unlocks logged", style = MaterialTheme.typography.titleSmall)
                Spacer(Modifier.height(6.dp))
            }
            items(emergencyUnlocks, key = { "unlock-${it.id}" }) { u ->
                Column(modifier = Modifier.padding(vertical = 8.dp)) {
                    Text("${u.appLabel} · ${u.dateKey}", style = MaterialTheme.typography.bodyMedium)
                    Text(
                        u.sentence,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                HorizontalDivider()
            }
        }

        item { Spacer(Modifier.height(16.dp)) }
    }
}
