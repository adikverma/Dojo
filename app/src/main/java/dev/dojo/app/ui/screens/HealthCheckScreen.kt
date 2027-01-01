package dev.dojo.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.dojo.app.service.PermissionsHealth

@Composable
fun HealthCheckScreen(
    health: PermissionsHealth,
    monitoringEnabled: Boolean,
    heartbeatStale: Boolean,
    accessibilityConnected: Boolean,
    accessibilityPausedForPayments: Boolean,
    onFixUsageAccess: () -> Unit,
    onFixOverlay: () -> Unit,
    onFixNotifications: () -> Unit,
    onFixBattery: () -> Unit,
    onFixCalendar: () -> Unit,
    onFixExactAlarms: () -> Unit,
    onFixAccessibility: () -> Unit,
    onPauseForPayments: () -> Unit,
    onOpenInspector: () -> Unit,
    onStartService: () -> Unit,
) {
    LazyColumn(modifier = Modifier.fillMaxWidth()) {
        item {
            Text("Health check", style = MaterialTheme.typography.headlineSmall)
            Spacer(Modifier.height(4.dp))
            Text(
                "Status of every permission and the offline monitoring service.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(12.dp))
        }

        if (monitoringEnabled && heartbeatStale) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.error.copy(alpha = 0.1f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(
                            "Monitoring appears stopped",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "Dojo hasn't recorded a foreground check recently while the screen is on. Restart the service or grant unrestricted battery.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Spacer(Modifier.height(10.dp))
                        Button(onClick = onStartService) { Text("Restart monitoring") }
                    }
                }
                Spacer(Modifier.height(12.dp))
            }
        }

        item {
            PermissionRow("Usage Access", "Phase 1 · Required", health.usageAccess, onFixUsageAccess)
            PermissionRow("Display over other apps", "Phase 1 · Required", health.overlay, onFixOverlay)
            PermissionRow("Notifications", "Phase 1 · Required", health.notifications, onFixNotifications)
            PermissionRow("Battery unrestricted", "Phase 1 · Recommended", health.batteryUnrestricted, onFixBattery)
            PermissionRow("Read Calendar (read-only)", "Phase 3 · Optional", health.calendarRead, onFixCalendar)
            PermissionRow("Exact alarms", "Phase 3 · Optional", health.exactAlarms, onFixExactAlarms)
            PermissionRow(
                "Accessibility screen identifier",
                "Phase 4 · Optional",
                accessibilityConnected || health.accessibilityEnabled,
                onFixAccessibility,
            )
            if (accessibilityConnected) {
                OutlinedButton(
                    onClick = onPauseForPayments,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                ) {
                    Text("Pause for payments")
                }
            } else if (accessibilityPausedForPayments) {
                Text(
                    "Paused for payments. To re-enable: Accessibility Settings -> Downloaded apps -> Dojo — Screen identifier -> ON.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
            OutlinedButton(
                onClick = onOpenInspector,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
            ) {
                Text("Open Screen Inspector & rules")
            }
        }

        item {
            Spacer(Modifier.height(16.dp))
            Button(onClick = onStartService, modifier = Modifier.fillMaxWidth()) {
                Text("Start / refresh monitoring service")
            }
            Spacer(Modifier.height(20.dp))
            Text("Battery target (<2% / day)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(4.dp))
            Text(
                "Check after 24h in Settings -> Battery -> Battery usage -> Dojo, or via adb shell dumpsys batterystats dev.dojo.app.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(16.dp))
            Text("Coming later", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(4.dp))
            Text(
                "Phase 5: app-specific Reels/Shorts drift rules.\nPhase 6: goals & coach.\nPhase 7: talk to Sensei.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun PermissionRow(
    label: String,
    subtitle: String,
    granted: Boolean,
    onFix: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(label, style = MaterialTheme.typography.bodyLarge)
            Text(
                "$subtitle · ${if (granted) "Granted" else "Action needed"}",
                style = MaterialTheme.typography.bodySmall,
                color = if (granted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
            )
        }
        if (!granted) {
            OutlinedButton(onClick = onFix) { Text("Fix") }
        }
    }
    HorizontalDivider()
}
