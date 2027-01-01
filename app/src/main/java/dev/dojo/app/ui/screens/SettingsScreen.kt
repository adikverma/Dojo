package dev.dojo.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun SettingsScreen(
    monitoringEnabled: Boolean,
    morningHour: Int,
    morningMinute: Int,
    eveningHour: Int,
    eveningMinute: Int,
    statusMessage: String?,
    accessibilityConnected: Boolean,
    onToggleMonitoring: (Boolean) -> Unit,
    onUpdateMorningTime: (Int, Int) -> Unit,
    onUpdateEveningTime: (Int, Int) -> Unit,
    onExportData: () -> Unit,
    onImportData: () -> Unit,
    onOpenInspector: () -> Unit,
    onPauseForPayments: () -> Unit,
    onOpenOnboarding: () -> Unit,
    onOpenAppInfo: () -> Unit,
    onClearHistory: () -> Unit,
) {
    var confirmClear by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            Text("Settings", style = MaterialTheme.typography.headlineSmall)
            Spacer(Modifier.height(4.dp))
            Text(
                "Fully offline · zero servers · allowBackup=false. You can always pause or uninstall Dojo.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(8.dp))
        }

        if (!statusMessage.isNullOrBlank()) {
            item {
                Text(
                    statusMessage,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.padding(vertical = 4.dp),
                )
            }
        }

        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Master switch", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Turn off monitoring anytime.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Switch(checked = monitoringEnabled, onCheckedChange = onToggleMonitoring)
            }
            HorizontalDivider()
        }

        item {
            Spacer(Modifier.height(8.dp))
            Text("Daily check-in notifications", style = MaterialTheme.typography.titleSmall)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Morning plan: %02d:%02d".format(morningHour, morningMinute))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(onClick = { onUpdateMorningTime((morningHour + 23) % 24, morningMinute) }) { Text("-1h") }
                    OutlinedButton(onClick = { onUpdateMorningTime((morningHour + 1) % 24, morningMinute) }) { Text("+1h") }
                }
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Evening review: %02d:%02d".format(eveningHour, eveningMinute))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(onClick = { onUpdateEveningTime((eveningHour + 23) % 24, eveningMinute) }) { Text("-1h") }
                    OutlinedButton(onClick = { onUpdateEveningTime((eveningHour + 1) % 24, eveningMinute) }) { Text("+1h") }
                }
            }
            HorizontalDivider()
        }

        item {
            Spacer(Modifier.height(8.dp))
            Text("Backup & export (local file only)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                Button(onClick = onExportData, modifier = Modifier.weight(1f)) { Text("Export JSON") }
                OutlinedButton(onClick = onImportData, modifier = Modifier.weight(1f)) { Text("Import JSON") }
            }
            Spacer(Modifier.height(6.dp))
            Text(
                "Uses Android Storage Access Framework. No storage permission or cloud upload.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            HorizontalDivider(modifier = Modifier.padding(top = 12.dp))
        }

        item {
            Spacer(Modifier.height(8.dp))
            Text("Phase 4 screen identifier (optional)", style = MaterialTheme.typography.titleSmall)
            OutlinedButton(onClick = onOpenInspector, modifier = Modifier.fillMaxWidth()) {
                Text("Screen Inspector & editable rules")
            }
            if (accessibilityConnected) {
                Button(onClick = onPauseForPayments, modifier = Modifier.fillMaxWidth()) {
                    Text("Pause for payments")
                }
            }
            HorizontalDivider(modifier = Modifier.padding(top = 12.dp))
        }

        item {
            Spacer(Modifier.height(8.dp))
            OutlinedButton(onClick = onOpenOnboarding, modifier = Modifier.fillMaxWidth()) {
                Text("Run permission walkthrough again")
            }
            OutlinedButton(onClick = onOpenAppInfo, modifier = Modifier.fillMaxWidth()) {
                Text("Android app info / uninstall")
            }
            OutlinedButton(onClick = { confirmClear = true }, modifier = Modifier.fillMaxWidth()) {
                Text("Clear history & screen time logs")
            }
            Spacer(Modifier.height(16.dp))
        }
    }

    if (confirmClear) {
        AlertDialog(
            onDismissRequest = { confirmClear = false },
            title = { Text("Clear history?") },
            text = { Text("Deletes local session history, computed screen time, and emergency unlock logs. Controlled apps, tasks, and focus blocks stay intact.") },
            confirmButton = {
                Button(onClick = {
                    onClearHistory()
                    confirmClear = false
                }) { Text("Clear") }
            },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancel") } },
        )
    }
}
