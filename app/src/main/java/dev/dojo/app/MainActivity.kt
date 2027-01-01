package dev.dojo.app

import android.Manifest
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Apps
import androidx.compose.material.icons.outlined.CheckBox
import androidx.compose.material.icons.outlined.HealthAndSafety
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import dev.dojo.app.data.apps.InstalledAppsRepository
import dev.dojo.app.data.calendar.CalendarReader
import dev.dojo.app.data.db.DailyScreenTimeEntity
import dev.dojo.app.data.export.DataExportManager
import dev.dojo.app.domain.planner.BusyInterval
import dev.dojo.app.domain.planner.TodayPlanner
import dev.dojo.app.service.AccessibilityBridge
import dev.dojo.app.service.MonitoringService
import dev.dojo.app.service.PermissionsChecker
import dev.dojo.app.service.TaskReminderScheduler
import dev.dojo.app.service.UsageEventsReader
import dev.dojo.app.ui.onboarding.OnboardingScreen
import dev.dojo.app.ui.screens.AppsScreen
import dev.dojo.app.ui.screens.HealthCheckScreen
import dev.dojo.app.ui.screens.HistoryScreen
import dev.dojo.app.ui.screens.ScreenInspectorScreen
import dev.dojo.app.ui.screens.SettingsScreen
import dev.dojo.app.ui.screens.TasksScreen
import dev.dojo.app.ui.screens.TodayScreen
import dev.dojo.app.ui.theme.DojoTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.ZoneId

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as DojoApplication
        val appsRepo = InstalledAppsRepository(this)
        val usageReader = UsageEventsReader(this)
        val calendarReader = CalendarReader(this)
        val scheduler = TaskReminderScheduler(this)

        setContent {
            DojoTheme {
                val scope = rememberCoroutineScope()
                val lifecycleOwner = LocalLifecycleOwner.current

                val onboardingComplete by app.preferences.onboardingComplete.collectAsState(initial = null)
                val monitoringEnabled by app.preferences.monitoringEnabled.collectAsState(initial = true)
                val lastHeartbeatMs by app.preferences.lastHeartbeatMs.collectAsState(initial = 0L)
                val morningHour by app.preferences.morningHour.collectAsState(initial = 8)
                val morningMinute by app.preferences.morningMinute.collectAsState(initial = 0)
                val eveningHour by app.preferences.eveningHour.collectAsState(initial = 21)
                val eveningMinute by app.preferences.eveningMinute.collectAsState(initial = 0)
                val inspectorEnabled by app.preferences.inspectorEnabled.collectAsState(initial = false)
                val inspectorTargetPackage by app.preferences.inspectorTargetPackage.collectAsState(initial = "")
                val a11yPausedForPayments by app.preferences.accessibilityPausedForPayments.collectAsState(initial = false)

                val accessibilityConnected by AccessibilityBridge.isConnected.collectAsState()
                val scopedPackages by AccessibilityBridge.scopedPackages.collectAsState()
                val detectedScreen by AccessibilityBridge.detectedScreen.collectAsState()

                val managedApps by app.database.dao().observeManagedApps().collectAsState(initial = emptyList())
                val activeSession by app.database.dao().observeActiveSession().collectAsState(initial = null)
                val dailyScreenTime by app.database.dao().observeDailyScreenTime().collectAsState(initial = emptyList())
                val sessionHistory by app.database.dao().observeSessionHistory().collectAsState(initial = emptyList())
                val emergencyUnlocks by app.database.dao().observeEmergencyUnlocks().collectAsState(initial = emptyList())
                val tasks by app.database.dao().observeTasks().collectAsState(initial = emptyList())
                val focusBlocks by app.database.dao().observeFocusBlocks().collectAsState(initial = emptyList())
                val screenRules by app.database.dao().observeScreenRules().collectAsState(initial = emptyList())
                val inspectedViewIds by app.database.dao().observeInspectedViewIds().collectAsState(initial = emptyList())

                var tab by remember { mutableStateOf("Today") }
                var forceOnboarding by remember { mutableStateOf(false) }
                var health by remember { mutableStateOf(PermissionsChecker.check(this@MainActivity)) }
                var settingsStatus by remember { mutableStateOf<String?>(null) }

                val refreshHealth = { health = PermissionsChecker.check(this@MainActivity) }

                val notifPermissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission()
                ) { refreshHealth() }

                val calendarPermissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission()
                ) { refreshHealth() }

                val exportLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.CreateDocument("application/json")
                ) { uri ->
                    if (uri != null) {
                        scope.launch {
                            val result = withContext(Dispatchers.IO) {
                                val payload = DataExportManager.buildExportPayload(app.database.dao())
                                DataExportManager.writeJsonToUri(this@MainActivity, uri, payload)
                            }
                            settingsStatus = result.fold(
                                onSuccess = { "Backup exported locally." },
                                onFailure = { "Export failed: ${it.message}" },
                            )
                        }
                    }
                }

                val importLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.OpenDocument()
                ) { uri ->
                    if (uri != null) {
                        scope.launch {
                            val result = withContext(Dispatchers.IO) {
                                DataExportManager.readAndValidateJsonFromUri(this@MainActivity, uri)
                                    .fold(
                                        onSuccess = { DataExportManager.importPayload(app.database.dao(), it) },
                                        onFailure = { Result.failure(it) },
                                    )
                            }
                            settingsStatus = result.fold(
                                onSuccess = { msg ->
                                    scheduler.refreshNextTaskReminderFromDb(app)
                                    msg
                                },
                                onFailure = { "Import failed: ${it.message}" },
                            )
                        }
                    }
                }

                DisposableEffect(lifecycleOwner) {
                    val observer = LifecycleEventObserver { _, event ->
                        if (event == Lifecycle.Event.ON_RESUME) {
                            refreshHealth()
                        }
                    }
                    lifecycleOwner.lifecycle.addObserver(observer)
                    onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
                }

                val startMonitor = {
                    if (health.usageAccess && health.overlay) {
                        runCatching {
                            ContextCompat.startForegroundService(
                                this@MainActivity,
                                Intent(this@MainActivity, MonitoringService::class.java),
                            )
                        }
                    }
                }

                val toggleMonitoring: (Boolean) -> Unit = { enabled ->
                    scope.launch { app.preferences.setMonitoringEnabled(enabled) }
                    if (enabled) {
                        startMonitor()
                    } else {
                        runCatching {
                            startService(
                                Intent(this@MainActivity, MonitoringService::class.java)
                                    .setAction(MonitoringService.ACTION_STOP)
                            )
                        }
                    }
                }

                val pauseForPayments: () -> Unit = {
                    val disabled = AccessibilityBridge.disableForPayments()
                    scope.launch {
                        app.preferences.setAccessibilityPausedForPayments(true)
                        app.preferences.setInspectorEnabled(false)
                    }
                    refreshHealth()
                    if (!disabled && health.accessibilityEnabled) {
                        startActivity(PermissionsChecker.accessibilitySettingsIntent())
                    }
                    settingsStatus = "Screen identifier paused for payments. Re-enable anytime in Accessibility Settings."
                }

                val refreshScreenTime: () -> Unit = {
                    scope.launch {
                        withContext(Dispatchers.IO) {
                            val computed = usageReader.computeRecentScreenTime(daysBack = 7).map {
                                DailyScreenTimeEntity(it.dateKey, it.packageName, it.durationMs, it.sessionsCount)
                            }
                            app.database.dao().upsertDailyScreenTime(computed)
                        }
                    }
                }

                LaunchedEffect(tab, health.usageAccess) {
                    if ((tab == "Today" || tab == "History") && health.usageAccess) {
                        refreshScreenTime()
                    }
                }

                if (onboardingComplete == null) {
                    return@DojoTheme
                }

                if (onboardingComplete == false || forceOnboarding) {
                    OnboardingScreen(
                        health = health,
                        onRequestUsageAccess = { startActivity(PermissionsChecker.usageAccessIntent()) },
                        onRequestOverlay = { startActivity(PermissionsChecker.overlayIntent(this@MainActivity)) },
                        onRequestNotifications = {
                            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        },
                        onRequestBattery = { startActivity(PermissionsChecker.batteryOptimizationIntent(this@MainActivity)) },
                        onRequestCalendar = {
                            calendarPermissionLauncher.launch(Manifest.permission.READ_CALENDAR)
                        },
                        onRequestExactAlarms = { startActivity(PermissionsChecker.exactAlarmIntent(this@MainActivity)) },
                        onComplete = {
                            forceOnboarding = false
                            scope.launch {
                                app.preferences.setOnboardingComplete(true)
                                scheduler.scheduleDailyPlan(morningHour, morningMinute, isMorning = true)
                                scheduler.scheduleDailyPlan(eveningHour, eveningMinute, isMorning = false)
                                scheduler.refreshNextTaskReminderFromDb(app)
                            }
                            startMonitor()
                        },
                    )
                    return@DojoTheme
                }

                val nowMs = System.currentTimeMillis()
                val zone = ZoneId.systemDefault()
                val endOfDayMs = LocalDate.now(zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
                var todayEvents by remember { mutableStateOf<List<dev.dojo.app.data.calendar.SyncedCalendarEvent>>(emptyList()) }
                LaunchedEffect(health.calendarRead, tab) {
                    todayEvents = if (health.calendarRead) {
                        withContext(Dispatchers.IO) {
                            calendarReader.readEvents(System.currentTimeMillis(), endOfDayMs)
                        }
                    } else {
                        emptyList()
                    }
                }
                val freeGaps = remember(todayEvents) {
                    TodayPlanner.computeFreeGaps(
                        busyIntervals = todayEvents.map { BusyInterval(it.startMs, it.endMs, it.title) },
                        windowStartMs = nowMs,
                        windowEndMs = endOfDayMs,
                    )
                }
                val activeCalTitles = remember(todayEvents) {
                    todayEvents.filter { it.startMs <= nowMs && it.endMs >= nowMs }.map { it.title }
                }
                val activeFocusLabels = remember(focusBlocks, activeCalTitles) {
                    TodayPlanner.activeFocusLabels(focusBlocks.map { it.toDomain() }, activeCalTitles, nowMs, zone)
                }
                val suggestedTask = remember(tasks, freeGaps) {
                    val gapMinutes = freeGaps.firstOrNull()?.durationMinutes ?: 60
                    TodayPlanner.suggestNextTask(tasks.map { it.toDomain() }, gapMinutes)
                }

                Scaffold(
                    topBar = {
                        TopAppBar(
                            title = { Text("Dojo") },
                            actions = {
                                IconButton(onClick = { tab = if (tab == "Settings") "Today" else "Settings" }) {
                                    Icon(Icons.Outlined.Settings, contentDescription = "Settings")
                                }
                            },
                        )
                    },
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
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                            .padding(horizontal = 20.dp, vertical = 12.dp),
                    ) {
                        when (tab) {
                            "Today" -> TodayScreen(
                                monitoringEnabled = monitoringEnabled,
                                onToggleMonitoring = toggleMonitoring,
                                activeSession = activeSession,
                                activeFocusLabels = activeFocusLabels,
                                todayScreenTime = dailyScreenTime,
                                calendarEvents = todayEvents,
                                hasCalendarPermission = health.calendarRead,
                                freeGaps = freeGaps,
                                suggestedTask = suggestedTask,
                                accessibilityConnected = accessibilityConnected,
                                accessibilityPausedForPayments = a11yPausedForPayments,
                                detectedScreenLabel = detectedScreen?.screenLabel,
                                onPauseForPayments = pauseForPayments,
                                onOpenInspector = { tab = "Inspector" },
                            )

                            "Apps" -> {
                                val launchable = remember { appsRepo.listLaunchableApps() }
                                AppsScreen(
                                    launchableApps = launchable,
                                    managedApps = managedApps,
                                    onUpsertApp = { entity ->
                                        scope.launch { app.database.dao().upsertManagedApp(entity) }
                                    },
                                )
                            }

                            "Tasks" -> TasksScreen(
                                tasks = tasks,
                                focusBlocks = focusBlocks,
                                managedApps = managedApps,
                                onUpsertTask = { task ->
                                    scope.launch {
                                        app.database.dao().upsertTask(task)
                                        scheduler.refreshNextTaskReminderFromDb(app)
                                    }
                                },
                                onDeleteTask = { id ->
                                    scope.launch {
                                        app.database.dao().deleteTask(id)
                                        scheduler.refreshNextTaskReminderFromDb(app)
                                    }
                                },
                                onUpsertFocusBlock = { block ->
                                    scope.launch { app.database.dao().upsertFocusBlock(block) }
                                },
                                onDeleteFocusBlock = { id ->
                                    scope.launch { app.database.dao().deleteFocusBlock(id) }
                                },
                            )

                            "History" -> HistoryScreen(
                                dailyTotals = dailyScreenTime,
                                sessions = sessionHistory,
                                emergencyUnlocks = emergencyUnlocks,
                                onRefreshScreenTime = refreshScreenTime,
                            )

                            "Health" -> HealthCheckScreen(
                                health = health,
                                monitoringEnabled = monitoringEnabled,
                                heartbeatStale = PermissionsChecker.isHeartbeatStale(
                                    lastHeartbeatMs = lastHeartbeatMs,
                                    isScreenOn = true,
                                    accessibilityConnected = accessibilityConnected,
                                ),
                                accessibilityConnected = accessibilityConnected,
                                accessibilityPausedForPayments = a11yPausedForPayments,
                                onFixUsageAccess = { startActivity(PermissionsChecker.usageAccessIntent()) },
                                onFixOverlay = { startActivity(PermissionsChecker.overlayIntent(this@MainActivity)) },
                                onFixNotifications = {
                                    if (!health.notifications) {
                                        notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                    } else {
                                        startActivity(PermissionsChecker.notificationIntent(this@MainActivity))
                                    }
                                },
                                onFixBattery = { startActivity(PermissionsChecker.batteryOptimizationIntent(this@MainActivity)) },
                                onFixCalendar = {
                                    calendarPermissionLauncher.launch(Manifest.permission.READ_CALENDAR)
                                },
                                onFixExactAlarms = { startActivity(PermissionsChecker.exactAlarmIntent(this@MainActivity)) },
                                onFixAccessibility = { startActivity(PermissionsChecker.accessibilitySettingsIntent()) },
                                onPauseForPayments = pauseForPayments,
                                onOpenInspector = { tab = "Inspector" },
                                onStartService = startMonitor,
                            )

                            "Inspector" -> ScreenInspectorScreen(
                                accessibilityConnected = accessibilityConnected,
                                accessibilityPausedForPayments = a11yPausedForPayments,
                                scopedPackages = scopedPackages,
                                detectedScreenLabel = detectedScreen?.screenLabel,
                                inspectorEnabled = inspectorEnabled,
                                inspectorTargetPackage = inspectorTargetPackage,
                                managedApps = managedApps,
                                inspectedViewIds = inspectedViewIds,
                                screenRules = screenRules,
                                onToggleInspector = { enabled ->
                                    scope.launch { app.preferences.setInspectorEnabled(enabled) }
                                },
                                onSelectInspectorTarget = { pkg ->
                                    scope.launch { app.preferences.setInspectorTargetPackage(pkg) }
                                },
                                onClearInspectedIds = {
                                    scope.launch { app.database.dao().clearInspectedViewIds() }
                                },
                                onPauseForPayments = pauseForPayments,
                                onOpenAccessibilitySettings = {
                                    startActivity(PermissionsChecker.accessibilitySettingsIntent())
                                },
                                onUpsertRule = { rule ->
                                    scope.launch { app.database.dao().upsertScreenRule(rule) }
                                },
                                onDeleteRule = { id ->
                                    scope.launch { app.database.dao().deleteScreenRule(id) }
                                },
                            )

                            "Settings" -> SettingsScreen(
                                monitoringEnabled = monitoringEnabled,
                                morningHour = morningHour,
                                morningMinute = morningMinute,
                                eveningHour = eveningHour,
                                eveningMinute = eveningMinute,
                                statusMessage = settingsStatus,
                                accessibilityConnected = accessibilityConnected,
                                onToggleMonitoring = toggleMonitoring,
                                onUpdateMorningTime = { h, m ->
                                    scope.launch {
                                        app.preferences.setMorningTime(h, m)
                                        scheduler.scheduleDailyPlan(h, m, isMorning = true)
                                    }
                                },
                                onUpdateEveningTime = { h, m ->
                                    scope.launch {
                                        app.preferences.setEveningTime(h, m)
                                        scheduler.scheduleDailyPlan(h, m, isMorning = false)
                                    }
                                },
                                onExportData = {
                                    exportLauncher.launch("dojo-backup-${LocalDate.now()}.json")
                                },
                                onImportData = {
                                    importLauncher.launch(arrayOf("application/json"))
                                },
                                onOpenInspector = { tab = "Inspector" },
                                onPauseForPayments = pauseForPayments,
                                onOpenOnboarding = { forceOnboarding = true },
                                onOpenAppInfo = { startActivity(PermissionsChecker.appDetailsIntent(this@MainActivity)) },
                                onClearHistory = {
                                    scope.launch {
                                        val dao = app.database.dao()
                                        dao.clearSessionHistory()
                                        dao.clearDailyScreenTime()
                                        dao.clearEmergencyUnlocks()
                                        settingsStatus = "Cleared history and screen time logs."
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}
