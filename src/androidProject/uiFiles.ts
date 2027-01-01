import type { AndroidProjectFile } from './buildFiles';

export const COMPOSE_UI_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/dev/dojo/app/ui/theme/DojoTheme.kt',
    group: 'Compose UI',
    purpose: 'Minimalist Material 3 light theme with single restrained cedar-pine accent color.',
    language: 'kotlin',
    content: `package dev.dojo.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DojoColors = lightColorScheme(
    primary = Color(0xFF235347),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE8F0ED),
    onPrimaryContainer = Color(0xFF132E27),
    background = Color(0xFFF6F6F3),
    onBackground = Color(0xFF171917),
    surface = Color.White,
    onSurface = Color(0xFF171917),
    surfaceVariant = Color(0xFFEEEEEA),
    onSurfaceVariant = Color(0xFF585D59),
    outline = Color(0xFFE2E4DF),
    error = Color(0xFFA62E2E),
)

@Composable
fun DojoTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DojoColors,
        typography = Typography(),
        content = content,
    )
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/ui/overlay/CheckInOverlayContent.kt',
    group: 'Compose UI',
    purpose: 'Full-screen check-in overlay: persona header, app name, time today, purpose buttons, 2/5/10/15/custom, Never mind.',
    language: 'kotlin',
    content: `package dev.dojo.app.ui.overlay

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.persona.PersonaCopy

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CheckInOverlayContent(
    persona: Persona,
    appLabel: String,
    usedTodayMinutes: Int,
    purposes: List<String>,
    onFocusChanged: (Boolean) -> Unit,
    onConfirm: (purpose: String, minutes: Int) -> Unit,
    onNeverMind: () -> Unit,
) {
    var selectedPurpose by remember { mutableStateOf(purposes.firstOrNull().orEmpty()) }
    var selectedMinutes by remember { mutableStateOf<Int?>(5) }
    var customMinutes by remember { mutableStateOf("") }
    var errorText by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            text = "\${persona.displayName} · \${persona.tierLabel}",
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.primary,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = PersonaCopy.checkInPrompt(persona, appLabel),
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "\${usedTodayMinutes}m used today · Next deadline: available in Phase 3",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        Spacer(Modifier.height(24.dp))
        Text("Purpose", style = MaterialTheme.typography.titleSmall)
        Spacer(Modifier.height(8.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            purposes.forEach { purpose ->
                FilterChip(
                    selected = selectedPurpose == purpose,
                    onClick = { selectedPurpose = purpose; errorText = null },
                    label = { Text(purpose) },
                )
            }
        }

        Spacer(Modifier.height(20.dp))
        Text("Time limit", style = MaterialTheme.typography.titleSmall)
        Spacer(Modifier.height(8.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(2, 5, 10, 15).forEach { mins ->
                FilterChip(
                    selected = selectedMinutes == mins,
                    onClick = { selectedMinutes = mins; customMinutes = ""; errorText = null },
                    label = { Text("\${mins}m") },
                )
            }
            FilterChip(
                selected = selectedMinutes == null,
                onClick = { selectedMinutes = null; onFocusChanged(true) },
                label = { Text("Custom") },
            )
        }

        if (selectedMinutes == null) {
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = customMinutes,
                onValueChange = { customMinutes = it.filter(Char::isDigit).take(3); errorText = null },
                label = { Text("Minutes (1–180)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { onFocusChanged(it.isFocused) },
            )
        }

        if (errorText != null) {
            Spacer(Modifier.height(12.dp))
            Text(errorText.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(28.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = onNeverMind, modifier = Modifier.weight(1f)) {
                Text("Never mind")
            }
            Button(
                onClick = {
                    val mins = selectedMinutes ?: customMinutes.toIntOrNull()
                    if (selectedPurpose.isBlank()) {
                        errorText = "Select a purpose first."
                    } else if (mins == null || mins !in 1..180) {
                        errorText = "Enter 1 to 180 minutes."
                    } else {
                        onConfirm(selectedPurpose, mins)
                    }
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Start timer")
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/ui/overlay/TimeUpOverlayContent.kt',
    group: 'Compose UI',
    purpose: 'Senpai gentle warning/expiry banner and Sensei firm full-screen overlay with one extension (<=5 min + reason).',
    language: 'kotlin',
    content: `package dev.dojo.app.ui.overlay

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.unit.dp

@Composable
fun TimeUpBannerContent(
    message: String,
    isWarning: Boolean,
    onDismiss: () -> Unit,
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 2.dp,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 40.dp),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    if (isWarning) "One minute remaining" else "Time is up",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                )
                Spacer(Modifier.height(4.dp))
                Text(message, style = MaterialTheme.typography.bodyMedium)
            }
            TextButton(onClick = onDismiss) { Text("OK") }
        }
    }
}

@Composable
fun TimeUpOverlayContent(
    message: String,
    canExtend: Boolean,
    onFocusChanged: (Boolean) -> Unit,
    onExtend: (minutes: Int, reason: String) -> Unit,
    onGoHome: () -> Unit,
) {
    var reason by remember { mutableStateOf("") }
    var extraMinutes by remember { mutableIntStateOf(3) }
    var error by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Sensei · Firm", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
        Spacer(Modifier.height(10.dp))
        Text(message, style = MaterialTheme.typography.headlineSmall)

        if (canExtend) {
            Spacer(Modifier.height(24.dp))
            Text("Need one short extension? (max 5 minutes)", style = MaterialTheme.typography.titleSmall)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(1, 2, 3, 5).forEach { mins ->
                    OutlinedButton(onClick = { extraMinutes = mins }) {
                        Text(if (extraMinutes == mins) "\${mins}m *" else "\${mins}m")
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = reason,
                onValueChange = { reason = it; error = null },
                label = { Text("Why do you need \${extraMinutes} more min?") },
                singleLine = false,
                maxLines = 2,
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { onFocusChanged(it.isFocused) },
            )
            if (error != null) {
                Spacer(Modifier.height(6.dp))
                Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
        }

        Spacer(Modifier.height(24.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            Button(onClick = onGoHome, modifier = Modifier.weight(1f)) {
                Text("Go Home")
            }
            if (canExtend) {
                OutlinedButton(
                    onClick = {
                        if (reason.trim().length < 3) {
                            error = "Write a brief reason (3+ chars)."
                        } else {
                            onExtend(extraMinutes, reason.trim())
                        }
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Extend \${extraMinutes}m")
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/MainActivity.kt',
    group: 'Compose UI',
    purpose: 'Single-activity Compose host with onboarding, bottom nav (Today, Apps, Tasks, History, Health), and Phase 1 controls.',
    language: 'kotlin',
    content: `package dev.dojo.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Apps
import androidx.compose.material.icons.outlined.CheckBox
import androidx.compose.material.icons.outlined.HealthAndSafety
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import dev.dojo.app.data.apps.InstalledAppsRepository
import dev.dojo.app.data.db.ManagedAppEntity
import dev.dojo.app.domain.persona.DefaultPurposes
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.service.MonitoringService
import dev.dojo.app.service.PermissionsChecker
import dev.dojo.app.ui.theme.DojoTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as DojoApplication
        val appsRepo = InstalledAppsRepository(this)

        setContent {
            DojoTheme {
                val scope = rememberCoroutineScope()
                val monitoringEnabled by app.preferences.monitoringEnabled.collectAsState(initial = true)
                val managedApps by app.database.dao().observeManagedApps().collectAsState(initial = emptyList())
                val activeSession by app.database.dao().observeActiveSession().collectAsState(initial = null)
                var tab by remember { mutableStateOf("Today") }
                val health = PermissionsChecker.check(this)

                Scaffold(
                    bottomBar = {
                        NavigationBar {
                            listOf(
                                "Today" to Icons.Outlined.Today,
                                "Apps" to Icons.Outlined.Apps,
                                "Tasks" to Icons.Outlined.CheckBox,
                                "History" to Icons.Outlined.History,
                                "Health" to Icons.Outlined.HealthAndSafety,
                            ).forEach { (label, icon) ->
                                NavigationBarItem(
                                    selected = tab == label,
                                    onClick = { tab = label },
                                    icon = { Icon(icon, contentDescription = label) },
                                    label = { Text(label) },
                                )
                            }
                        }
                    },
                ) { innerPadding ->
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                            .padding(horizontal = 20.dp, vertical = 16.dp),
                    ) {
                        when (tab) {
                            "Today" -> {
                                Text("Dojo", style = MaterialTheme.typography.headlineMedium)
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    "Offline Phase 1 monitor active only while unlocked.",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Spacer(Modifier.height(20.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("Monitoring", style = MaterialTheme.typography.titleMedium)
                                    Switch(
                                        checked = monitoringEnabled,
                                        onCheckedChange = { enabled ->
                                            scope.launch { app.preferences.setMonitoringEnabled(enabled) }
                                            if (enabled) {
                                                ContextCompat.startForegroundService(
                                                    this@MainActivity,
                                                    Intent(this@MainActivity, MonitoringService::class.java),
                                                )
                                            }
                                        },
                                    )
                                }
                                HorizontalDivider(modifier = Modifier.padding(vertical = 16.dp))
                                Text("Active session", style = MaterialTheme.typography.titleSmall)
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    activeSession?.let {
                                        "\${it.stateName} · \${it.appLabel ?: "None"}"
                                    } ?: "IDLE · No controlled app open",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }

                            "Apps" -> {
                                val launchable = remember { appsRepo.listLaunchableApps() }
                                val byPkg = managedApps.associateBy { it.packageName }
                                Text("Controlled apps", style = MaterialTheme.typography.headlineSmall)
                                Spacer(Modifier.height(12.dp))
                                LazyColumn {
                                    items(launchable, key = { it.packageName }) { item ->
                                        val saved = byPkg[item.packageName]
                                        val enabled = saved?.enabled == true
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 10.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(item.label, style = MaterialTheme.typography.bodyLarge)
                                                Text(
                                                    if (item.isAllowListed) "Protected safety allow list"
                                                    else saved?.personaName ?: item.packageName,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                            Switch(
                                                checked = enabled,
                                                enabled = !item.isAllowListed,
                                                onCheckedChange = { checked ->
                                                    scope.launch {
                                                        app.database.dao().upsertManagedApp(
                                                            ManagedAppEntity(
                                                                packageName = item.packageName,
                                                                label = item.label,
                                                                enabled = checked,
                                                                personaName = saved?.personaName ?: Persona.SENSEI.name,
                                                                purposesDelimited = saved?.purposesDelimited
                                                                    ?: DefaultPurposes.forPackage(item.packageName).joinToString("\\n"),
                                                            )
                                                        )
                                                    }
                                                },
                                            )
                                        }
                                        HorizontalDivider()
                                    }
                                }
                            }

                            "Health" -> {
                                Text("Health check", style = MaterialTheme.typography.headlineSmall)
                                Spacer(Modifier.height(16.dp))
                                PermissionRow("Usage Access", health.usageAccess) {
                                    startActivity(PermissionsChecker.usageAccessIntent())
                                }
                                PermissionRow("Display over other apps", health.overlay) {
                                    startActivity(PermissionsChecker.overlayIntent(this@MainActivity))
                                }
                                PermissionRow("Notifications", health.notifications) {
                                    startActivity(PermissionsChecker.notificationIntent(this@MainActivity))
                                }
                                PermissionRow("Battery unrestricted (optional)", health.batteryUnrestricted) {
                                    startActivity(PermissionsChecker.batteryOptimizationIntent(this@MainActivity))
                                }
                                Spacer(Modifier.height(20.dp))
                                Button(onClick = {
                                    ContextCompat.startForegroundService(
                                        this@MainActivity,
                                        Intent(this@MainActivity, MonitoringService::class.java),
                                    )
                                }) {
                                    Text("Start monitoring service")
                                }
                            }

                            else -> {
                                Text(tab, style = MaterialTheme.typography.headlineSmall)
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    "Coming later in the phased roadmap.",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PermissionRow(label: String, granted: Boolean, onFix: () -> Unit) {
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
                if (granted) "Granted" else "Action needed",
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
`,
  },
];
