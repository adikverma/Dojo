package dev.dojo.app.ui.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import dev.dojo.app.service.PermissionsHealth

private data class PermissionStep(
    val title: String,
    val phaseLabel: String,
    val explanation: String,
    val optional: Boolean,
    val isGranted: (PermissionsHealth) -> Boolean,
)

private val STEPS = listOf(
    PermissionStep(
        title = "Usage Access",
        phaseLabel = "Phase 1 · Required",
        explanation = "Lets Dojo see which app is in front and compute your screen time locally from system events. No message text or screen contents are ever read.",
        optional = false,
        isGranted = { it.usageAccess },
    ),
    PermissionStep(
        title = "Display over other apps",
        phaseLabel = "Phase 1 · Required",
        explanation = "Allows Dojo to show the check-in screen and time-up prompt directly over apps you choose to control.",
        optional = false,
        isGranted = { it.overlay },
    ),
    PermissionStep(
        title = "Notifications",
        phaseLabel = "Phase 1 · Required",
        explanation = "Used for the quiet foreground-service indicator, 60-second session warnings, Senpai nudges, and task reminders.",
        optional = false,
        isGranted = { it.notifications },
    ),
    PermissionStep(
        title = "Unrestricted battery",
        phaseLabel = "Phase 1 · Recommended",
        explanation = "Prevents Android from putting Dojo's check-in monitor to sleep. Dojo still pauses completely when the screen is off and targets under 2% battery a day.",
        optional = true,
        isGranted = { it.batteryUnrestricted },
    ),
    PermissionStep(
        title = "Read Calendar",
        phaseLabel = "Phase 3 · Optional",
        explanation = "Read-only access to already-synced calendar events on your phone so Today shows free gaps and focus blocks can escalate during classes or meetings. Zero WRITE_CALENDAR permission.",
        optional = true,
        isGranted = { it.calendarRead },
    ),
    PermissionStep(
        title = "Exact alarms",
        phaseLabel = "Phase 3 · Optional",
        explanation = "Lets Dojo schedule the single next upcoming task reminder and your morning/evening check-in on time.",
        optional = true,
        isGranted = { it.exactAlarms },
    ),
)

@Composable
fun OnboardingScreen(
    health: PermissionsHealth,
    onRequestUsageAccess: () -> Unit,
    onRequestOverlay: () -> Unit,
    onRequestNotifications: () -> Unit,
    onRequestBattery: () -> Unit,
    onRequestCalendar: () -> Unit,
    onRequestExactAlarms: () -> Unit,
    onComplete: () -> Unit,
) {
    var index by remember { mutableIntStateOf(0) }
    val step = STEPS[index]
    val granted = step.isGranted(health)

    val triggerAction = {
        when (index) {
            0 -> onRequestUsageAccess()
            1 -> onRequestOverlay()
            2 -> onRequestNotifications()
            3 -> onRequestBattery()
            4 -> onRequestCalendar()
            5 -> onRequestExactAlarms()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Column {
            Spacer(Modifier.height(24.dp))
            Text("Dojo setup", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.height(8.dp))
            LinearProgressIndicator(
                progress = { (index + 1).toFloat() / STEPS.size.toFloat() },
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(28.dp))
            Text(step.phaseLabel, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(6.dp))
            Text(step.title, style = MaterialTheme.typography.headlineMedium)
            Spacer(Modifier.height(12.dp))
            Text(
                step.explanation,
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(20.dp))
            Text(
                if (granted) "Status: Granted" else "Status: Not granted yet",
                style = MaterialTheme.typography.titleSmall,
                color = if (granted) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
            )
        }

        Column {
            if (!granted) {
                Button(
                    onClick = triggerAction,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Grant ${step.title}")
                }
                Spacer(Modifier.height(10.dp))
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                if (index > 0) {
                    OutlinedButton(onClick = { index -= 1 }) { Text("Back") }
                } else {
                    TextButton(onClick = onComplete) { Text("Skip setup") }
                }

                if (index < STEPS.lastIndex) {
                    if (granted) {
                        Button(onClick = { index += 1 }) { Text("Next") }
                    } else {
                        OutlinedButton(onClick = { index += 1 }) { Text(if (step.optional) "Skip" else "Next") }
                    }
                } else {
                    Button(onClick = onComplete) { Text("Finish") }
                }
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}
