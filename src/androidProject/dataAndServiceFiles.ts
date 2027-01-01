import type { AndroidProjectFile } from './buildFiles';

export const DATA_AND_SERVICE_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/dev/dojo/app/DojoApplication.kt',
    group: 'Data & Workers',
    purpose: 'Initializes Room, DataStore, and schedules daily 90-day retention WorkManager job.',
    language: 'kotlin',
    content: `package dev.dojo.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import dev.dojo.app.data.db.DojoDatabase
import dev.dojo.app.data.prefs.DojoPreferences
import dev.dojo.app.worker.RetentionCleanupWorker
import java.util.concurrent.TimeUnit

class DojoApplication : Application() {
    lateinit var database: DojoDatabase
        private set
    lateinit var preferences: DojoPreferences
        private set

    override fun onCreate() {
        super.onCreate()
        database = DojoDatabase.build(this)
        preferences = DojoPreferences(this)
        createNotificationChannels()
        scheduleDailyRetentionJob()
    }

    private fun createNotificationChannels() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_FGS,
                getString(R.string.fgs_channel_name),
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = getString(R.string.fgs_channel_desc)
                setShowBadge(false)
            }
        )
        manager.createNotificationChannel(
            NotificationChannel(
                CHANNEL_NUDGE,
                getString(R.string.nudge_channel_name),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = getString(R.string.nudge_channel_desc)
            }
        )
    }

    private fun scheduleDailyRetentionJob() {
        val request = PeriodicWorkRequestBuilder<RetentionCleanupWorker>(1, TimeUnit.DAYS).build()
        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "dojo_daily_retention",
            ExistingPeriodicWorkPolicy.KEEP,
            request,
        )
    }

    companion object {
        const val CHANNEL_FGS = "dojo_fgs"
        const val CHANNEL_NUDGE = "dojo_nudge"
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/db/Entities.kt',
    group: 'Data & Workers',
    purpose: 'Room entities: controlled app rules, active session (persisted across reboot), and 90-day session history.',
    language: 'kotlin',
    content: `package dev.dojo.app.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.session.SessionSnapshot
import dev.dojo.app.domain.session.SessionState

@Entity(tableName = "managed_apps")
data class ManagedAppEntity(
    @PrimaryKey val packageName: String,
    val label: String,
    val enabled: Boolean,
    val personaName: String,
    val purposesDelimited: String, // newline-separated editable list
)

@Entity(tableName = "active_session")
data class ActiveSessionEntity(
    @PrimaryKey val id: Int = 1,
    val stateName: String,
    val packageName: String?,
    val appLabel: String?,
    val personaName: String?,
    val purpose: String?,
    val startedAtMs: Long?,
    val allocatedMinutes: Int?,
    val warningAtMs: Long?,
    val expiresAtMs: Long?,
    val cooldownUntilMs: Long?,
    val leftForegroundAtMs: Long?,
    val extensionUsed: Boolean,
    val extensionReason: String?,
    val lastUpdatedAtMs: Long,
) {
    fun toSnapshot(): SessionSnapshot = SessionSnapshot(
        state = runCatching { SessionState.valueOf(stateName) }.getOrDefault(SessionState.IDLE),
        packageName = packageName,
        appLabel = appLabel,
        persona = personaName?.let { runCatching { Persona.valueOf(it) }.getOrNull() },
        purpose = purpose,
        startedAtMs = startedAtMs,
        allocatedMinutes = allocatedMinutes,
        warningAtMs = warningAtMs,
        expiresAtMs = expiresAtMs,
        cooldownUntilMs = cooldownUntilMs,
        leftForegroundAtMs = leftForegroundAtMs,
        extensionUsed = extensionUsed,
        extensionReason = extensionReason,
        lastUpdatedAtMs = lastUpdatedAtMs,
    )

    companion object {
        fun fromSnapshot(s: SessionSnapshot): ActiveSessionEntity = ActiveSessionEntity(
            id = 1,
            stateName = s.state.name,
            packageName = s.packageName,
            appLabel = s.appLabel,
            personaName = s.persona?.name,
            purpose = s.purpose,
            startedAtMs = s.startedAtMs,
            allocatedMinutes = s.allocatedMinutes,
            warningAtMs = s.warningAtMs,
            expiresAtMs = s.expiresAtMs,
            cooldownUntilMs = s.cooldownUntilMs,
            leftForegroundAtMs = s.leftForegroundAtMs,
            extensionUsed = s.extensionUsed,
            extensionReason = s.extensionReason,
            lastUpdatedAtMs = s.lastUpdatedAtMs,
        )
    }
}

@Entity(tableName = "session_history")
data class SessionHistoryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val packageName: String,
    val purpose: String?,
    val durationMs: Long,
    val recordedAtMs: Long,
)
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/db/DojoDatabase.kt',
    group: 'Data & Workers',
    purpose: 'Room DAO and database definition (single private local SQLite store).',
    language: 'kotlin',
    content: `package dev.dojo.app.data.db

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Dao
interface DojoDao {
    @Query("SELECT * FROM managed_apps ORDER BY label ASC")
    fun observeManagedApps(): Flow<List<ManagedAppEntity>>

    @Query("SELECT * FROM managed_apps WHERE packageName = :pkg LIMIT 1")
    suspend fun getManagedApp(pkg: String): ManagedAppEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertManagedApp(app: ManagedAppEntity)

    @Query("SELECT * FROM active_session WHERE id = 1 LIMIT 1")
    suspend fun getActiveSession(): ActiveSessionEntity?

    @Query("SELECT * FROM active_session WHERE id = 1 LIMIT 1")
    fun observeActiveSession(): Flow<ActiveSessionEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveActiveSession(session: ActiveSessionEntity)

    @Insert
    suspend fun insertHistory(entry: SessionHistoryEntity)

    @Query("DELETE FROM session_history WHERE recordedAtMs < :cutoffMs")
    suspend fun deleteHistoryOlderThan(cutoffMs: Long): Int
}

@Database(
    entities = [ManagedAppEntity::class, ActiveSessionEntity::class, SessionHistoryEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class DojoDatabase : RoomDatabase() {
    abstract fun dao(): DojoDao

    companion object {
        fun build(context: Context): DojoDatabase = Room.databaseBuilder(
            context.applicationContext,
            DojoDatabase::class.java,
            "dojo_private.db",
        ).build()
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/prefs/DojoPreferences.kt',
    group: 'Data & Workers',
    purpose: 'DataStore preferences for onboarding, master pause/off switch, and event cursor timestamp.',
    language: 'kotlin',
    content: `package dev.dojo.app.data.prefs

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "dojo_prefs")

class DojoPreferences(private val context: Context) {
    private object Keys {
        val MONITORING_ENABLED = booleanPreferencesKey("monitoring_enabled")
        val ONBOARDING_COMPLETE = booleanPreferencesKey("onboarding_complete")
        val LAST_EVENT_CURSOR_MS = longPreferencesKey("last_event_cursor_ms")
        val LAST_HEARTBEAT_MS = longPreferencesKey("last_heartbeat_ms")
    }

    val monitoringEnabled: Flow<Boolean> =
        context.dataStore.data.map { it[Keys.MONITORING_ENABLED] ?: true }

    val onboardingComplete: Flow<Boolean> =
        context.dataStore.data.map { it[Keys.ONBOARDING_COMPLETE] ?: false }

    val lastHeartbeatMs: Flow<Long> =
        context.dataStore.data.map { it[Keys.LAST_HEARTBEAT_MS] ?: 0L }

    suspend fun setMonitoringEnabled(enabled: Boolean) {
        context.dataStore.edit { it[Keys.MONITORING_ENABLED] = enabled }
    }

    suspend fun setOnboardingComplete(done: Boolean) {
        context.dataStore.edit { it[Keys.ONBOARDING_COMPLETE] = done }
    }

    suspend fun getLastEventCursorMs(): Long =
        context.dataStore.data.first()[Keys.LAST_EVENT_CURSOR_MS] ?: 0L

    suspend fun setLastEventCursorMs(cursorMs: Long) {
        context.dataStore.edit { it[Keys.LAST_EVENT_CURSOR_MS] = cursorMs }
    }

    suspend fun recordHeartbeat(nowMs: Long) {
        context.dataStore.edit { it[Keys.LAST_HEARTBEAT_MS] = nowMs }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/data/apps/InstalledAppsRepository.kt',
    group: 'Data & Workers',
    purpose: 'Lists launchable apps using ACTION_MAIN + CATEGORY_LAUNCHER <queries> (no QUERY_ALL_PACKAGES).',
    language: 'kotlin',
    content: `package dev.dojo.app.data.apps

import android.content.Context
import android.content.Intent
import dev.dojo.app.domain.allowlist.AllowList

data class LaunchableApp(
    val packageName: String,
    val label: String,
    val isAllowListed: Boolean,
)

class InstalledAppsRepository(private val context: Context) {
    fun listLaunchableApps(): List<LaunchableApp> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = pm.queryIntentActivities(intent, 0)
        return resolved
            .mapNotNull { info ->
                val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
                val label = runCatching { info.loadLabel(pm).toString() }.getOrDefault(pkg)
                LaunchableApp(
                    packageName = pkg,
                    label = label,
                    isAllowListed = AllowList.isProtected(pkg),
                )
            }
            .distinctBy { it.packageName }
            .sortedBy { it.label.lowercase() }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/worker/RetentionCleanupWorker.kt',
    group: 'Data & Workers',
    purpose: 'Daily WorkManager job deleting session detail older than 90 days.',
    language: 'kotlin',
    content: `package dev.dojo.app.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dev.dojo.app.DojoApplication

class RetentionCleanupWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val app = applicationContext as? DojoApplication ?: return Result.success()
        val ninetyDaysMs = 90L * 24L * 60L * 60L * 1000L
        val cutoff = System.currentTimeMillis() - ninetyDaysMs
        runCatching { app.database.dao().deleteHistoryOlderThan(cutoff) }
        return Result.success()
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/UsageEventsReader.kt',
    group: 'Monitoring Service',
    purpose: 'Reads only UsageStatsManager events since the last cursor timestamp, plus on-demand today screen time.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import java.util.Calendar

class UsageEventsReader(context: Context) {
    private val usageStatsManager =
        context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager

    data class ForegroundResult(
        val packageName: String?,
        val newCursorMs: Long,
    )

    /** Reads only delta events since [sinceMs] to keep CPU and battery minimal. */
    fun pollForegroundChange(sinceMs: Long, nowMs: Long): ForegroundResult {
        val manager = usageStatsManager ?: return ForegroundResult(null, nowMs)
        val start = if (sinceMs in 1 until nowMs) sinceMs else (nowMs - 5_000L).coerceAtLeast(0L)
        return runCatching {
            val events = manager.queryEvents(start, nowMs)
            val event = UsageEvents.Event()
            var latestForeground: String? = null
            var latestTime = start
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED) {
                    if (event.timeStamp >= latestTime) {
                        latestTime = event.timeStamp
                        latestForeground = event.packageName
                    }
                }
            }
            ForegroundResult(latestForeground, nowMs)
        }.getOrElse {
            ForegroundResult(null, nowMs)
        }
    }

    /** Calculated on-demand when check-in overlay or screen time UI opens. */
    fun todayUsageMinutes(packageName: String): Int {
        val manager = usageStatsManager ?: return 0
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val stats = runCatching {
            manager.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY,
                cal.timeInMillis,
                System.currentTimeMillis(),
            )
        }.getOrNull() ?: return 0
        val totalMs = stats.filter { it.packageName == packageName }.sumOf { it.totalTimeInForeground }
        return (totalMs / 60_000L).toInt()
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/OverlayLifecycleOwner.kt',
    group: 'Monitoring Service',
    purpose: 'LifecycleOwner + SavedStateRegistryOwner + ViewModelStoreOwner attached cleanly to WindowManager ComposeView.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.view.View
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner

/**
 * Manages Lifecycle, SavedState, and ViewModelStore trees for a WindowManager-hosted ComposeView.
 * Always call [attachTo] before addView and [destroy] immediately after removeView.
 */
class OverlayLifecycleOwner : SavedStateRegistryOwner, ViewModelStoreOwner {
    private val lifecycleRegistry = LifecycleRegistry(this)
    private val savedStateController = SavedStateRegistryController.create(this)
    override val viewModelStore: ViewModelStore = ViewModelStore()

    override val lifecycle: Lifecycle
        get() = lifecycleRegistry

    override val savedStateRegistry: SavedStateRegistry
        get() = savedStateController.savedStateRegistry

    fun attachTo(view: View) {
        savedStateController.performRestore(null)
        view.setViewTreeLifecycleOwner(this)
        view.setViewTreeSavedStateRegistryOwner(this)
        view.setViewTreeViewModelStoreOwner(this)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_CREATE)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_START)
        lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_RESUME)
    }

    fun destroy() {
        if (lifecycleRegistry.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_PAUSE)
        }
        if (lifecycleRegistry.currentState.isAtLeast(Lifecycle.State.STARTED)) {
            lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_STOP)
        }
        if (lifecycleRegistry.currentState.isAtLeast(Lifecycle.State.CREATED)) {
            lifecycleRegistry.handleLifecycleEvent(Lifecycle.Event.ON_DESTROY)
        }
        viewModelStore.clear()
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/OverlayController.kt',
    group: 'Monitoring Service',
    purpose: 'Adds/removes TYPE_APPLICATION_OVERLAY ComposeView safely with soft-keyboard focus toggle and fail-open handling.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.content.Context
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ComposeView
import dev.dojo.app.ui.theme.DojoTheme

class OverlayController(private val context: Context) {
    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())

    private var composeView: ComposeView? = null
    private var lifecycleOwner: OverlayLifecycleOwner? = null
    private var currentParams: WindowManager.LayoutParams? = null

    fun show(
        fullScreen: Boolean = true,
        focusableForInput: Boolean = true,
        content: @Composable (setInputFocus: (Boolean) -> Unit) -> Unit,
    ) {
        if (!Settings.canDrawOverlays(context)) return
        mainHandler.post {
            removeImmediate()
            runCatching {
                val owner = OverlayLifecycleOwner()
                val view = ComposeView(context).apply {
                    setContent {
                        DojoTheme {
                            content { wantsFocus -> updateFocusable(wantsFocus) }
                        }
                    }
                }
                val flags = if (focusableForInput) {
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                } else {
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                }
                val params = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    if (fullScreen) WindowManager.LayoutParams.MATCH_PARENT else WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    flags,
                    PixelFormat.TRANSLUCENT,
                ).apply {
                    gravity = if (fullScreen) Gravity.CENTER else Gravity.TOP
                    softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                }
                owner.attachTo(view)
                windowManager.addView(view, params)
                composeView = view
                lifecycleOwner = owner
                currentParams = params
            }.onFailure {
                // Hard Rule #6: Fail open and clean up.
                removeImmediate()
            }
        }
    }

    private fun updateFocusable(wantsFocus: Boolean) {
        val view = composeView ?: return
        val params = currentParams ?: return
        val newFlags = if (wantsFocus) {
            params.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()
        } else {
            params.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        }
        if (newFlags != params.flags) {
            params.flags = newFlags
            runCatching { windowManager.updateViewLayout(view, params) }
        }
    }

    fun hide() {
        mainHandler.post { removeImmediate() }
    }

    private fun removeImmediate() {
        val view = composeView
        val owner = lifecycleOwner
        composeView = null
        lifecycleOwner = null
        currentParams = null
        if (view != null) {
            runCatching { windowManager.removeViewImmediate(view) }
        }
        owner?.destroy()
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/BootCompletedReceiver.kt',
    group: 'Monitoring Service',
    purpose: 'Restarts MonitoringService and reschedules Phase 3 daily plan & task reminder alarms after Pixel reboot.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (
            intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_LOCKED_BOOT_COMPLETED
        ) {
            runCatching {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, MonitoringService::class.java),
                )
            }
            // Phase 3: reschedule single daily plan alarms & next upcoming task reminder after reboot.
            runCatching {
                val scheduler = TaskReminderScheduler(context)
                scheduler.scheduleDailyPlan(hour = 8, minute = 0, isMorning = true)
                scheduler.scheduleDailyPlan(hour = 21, minute = 0, isMorning = false)
                // After registering TaskEntity DAO in DojoDatabase (v3), query the single next open task
                // via TodayPlanner.nextReminder(...) and call scheduler.scheduleNextTaskReminder(...).
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/PermissionsChecker.kt',
    group: 'Monitoring Service',
    purpose: 'Checks Usage Access, Overlay, Notifications, Battery Optimization, and builds Settings intents.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.Manifest
import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import androidx.core.content.ContextCompat

data class PermissionsHealth(
    val usageAccess: Boolean,
    val overlay: Boolean,
    val notifications: Boolean,
    val batteryUnrestricted: Boolean,
)

object PermissionsChecker {
    fun check(context: Context): PermissionsHealth {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName,
        )
        val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return PermissionsHealth(
            usageAccess = mode == AppOpsManager.MODE_ALLOWED,
            overlay = Settings.canDrawOverlays(context),
            notifications = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED,
            batteryUnrestricted = power.isIgnoringBatteryOptimizations(context.packageName),
        )
    }

    fun usageAccessIntent(): Intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)

    fun overlayIntent(context: Context): Intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:\${context.packageName}"),
    )

    fun notificationIntent(context: Context): Intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    }

    fun batteryOptimizationIntent(context: Context): Intent = Intent(
        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
        Uri.parse("package:\${context.packageName}"),
    )
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/service/MonitoringService.kt',
    group: 'Monitoring Service',
    purpose: 'specialUse foreground service polling every 1.5s only while screen is on and unlocked, scheduling ONE session timer.',
    language: 'kotlin',
    content: `package dev.dojo.app.service

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import dev.dojo.app.DojoApplication
import dev.dojo.app.R
import dev.dojo.app.data.db.ActiveSessionEntity
import dev.dojo.app.data.db.SessionHistoryEntity
import dev.dojo.app.domain.persona.DefaultPurposes
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.session.ManagedApp
import dev.dojo.app.domain.session.SessionEffect
import dev.dojo.app.domain.session.SessionEvent
import dev.dojo.app.domain.session.SessionSnapshot
import dev.dojo.app.domain.session.SessionStateMachine
import dev.dojo.app.ui.overlay.CheckInOverlayContent
import dev.dojo.app.ui.overlay.TimeUpBannerContent
import dev.dojo.app.ui.overlay.TimeUpOverlayContent
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class MonitoringService : LifecycleService() {
    private lateinit var app: DojoApplication
    private lateinit var reader: UsageEventsReader
    private lateinit var overlay: OverlayController

    private var currentSnapshot = SessionSnapshot()
    private var lastForegroundPkg: String? = null
    private var pollJob: Job? = null
    private var timerJob: Job? = null
    private var isScreenInteractive = true

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    isScreenInteractive = false
                    pollJob?.cancel()
                    dispatch(SessionEvent.ScreenOff(System.currentTimeMillis()))
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    if (isUnlocked()) {
                        isScreenInteractive = true
                        startPollingLoop()
                    }
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        app = application as DojoApplication
        reader = UsageEventsReader(this)
        overlay = OverlayController(this)

        startForeground(NOTIFICATION_ID, buildFgsNotification())

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        registerReceiver(screenReceiver, filter)

        lifecycleScope.launch {
            currentSnapshot = app.database.dao().getActiveSession()?.toSnapshot() ?: SessionSnapshot()
            dispatch(SessionEvent.ResumeAfterRestart(lastForegroundPkg, System.currentTimeMillis()))
            if (isUnlocked()) {
                startPollingLoop()
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        return START_STICKY
    }

    override fun onDestroy() {
        pollJob?.cancel()
        timerJob?.cancel()
        overlay.hide()
        runCatching { unregisterReceiver(screenReceiver) }
        super.onDestroy()
    }

    private fun isUnlocked(): Boolean {
        val power = getSystemService(Context.POWER_SERVICE) as PowerManager
        val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        return power.isInteractive && !keyguard.isKeyguardLocked
    }

    private fun startPollingLoop() {
        if (pollJob?.isActive == true) return
        pollJob = lifecycleScope.launch {
            while (isScreenInteractive && isUnlocked()) {
                val now = System.currentTimeMillis()
                val enabled = app.preferences.monitoringEnabled.first()
                if (enabled) {
                    val cursor = app.preferences.getLastEventCursorMs()
                    val result = reader.pollForegroundChange(cursor, now)
                    app.preferences.setLastEventCursorMs(result.newCursorMs)
                    app.preferences.recordHeartbeat(now)

                    val pkg = result.packageName
                    if (pkg != null && pkg != lastForegroundPkg) {
                        val previous = lastForegroundPkg
                        lastForegroundPkg = pkg
                        if (previous != null) {
                            dispatch(SessionEvent.AppBackgrounded(previous, now))
                        }
                        val entity = app.database.dao().getManagedApp(pkg)
                        val managed = entity?.let {
                            ManagedApp(
                                packageName = it.packageName,
                                label = it.label,
                                enabled = it.enabled,
                                persona = runCatching { Persona.valueOf(it.personaName) }.getOrDefault(Persona.SENSEI),
                                purposes = it.purposesDelimited.lines().filter { line -> line.isNotBlank() }
                                    .ifEmpty { DefaultPurposes.forPackage(pkg) },
                            )
                        }
                        dispatch(SessionEvent.AppForegrounded(pkg, managed, now, monitoringEnabled = true))
                    }
                }
                delay(POLL_INTERVAL_MS)
            }
        }
    }

    private fun dispatch(event: SessionEvent) {
        val result = SessionStateMachine.reduce(currentSnapshot, event)
        currentSnapshot = result.snapshot
        lifecycleScope.launch {
            app.database.dao().saveActiveSession(ActiveSessionEntity.fromSnapshot(currentSnapshot))
            result.effects.forEach { handleEffect(it) }
        }
    }

    private suspend fun handleEffect(effect: SessionEffect) {
        when (effect) {
            is SessionEffect.HideOverlay -> overlay.hide()
            is SessionEffect.CancelTimer -> timerJob?.cancel()
            is SessionEffect.ScheduleTimer -> {
                timerJob?.cancel()
                timerJob = lifecycleScope.launch {
                    delay(effect.delayMs.coerceAtLeast(0L))
                    dispatch(SessionEvent.TimerFired(System.currentTimeMillis()))
                }
            }
            is SessionEffect.GoHome -> {
                val home = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_HOME)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                runCatching { startActivity(home) }
            }
            is SessionEffect.PostNotification -> postNudgeNotification(effect.title, effect.body)
            is SessionEffect.RecordUsage -> {
                app.database.dao().insertHistory(
                    SessionHistoryEntity(
                        packageName = effect.packageName,
                        purpose = effect.purpose,
                        durationMs = effect.durationMs,
                        recordedAtMs = System.currentTimeMillis(),
                    )
                )
            }
            is SessionEffect.ShowCheckIn -> {
                val usedMinutes = reader.todayUsageMinutes(effect.packageName)
                val entity = app.database.dao().getManagedApp(effect.packageName)
                val purposes = entity?.purposesDelimited?.lines()?.filter { it.isNotBlank() }
                    ?.ifEmpty { DefaultPurposes.forPackage(effect.packageName) }
                    ?: DefaultPurposes.forPackage(effect.packageName)
                overlay.show(fullScreen = true, focusableForInput = true) { setInputFocus ->
                    CheckInOverlayContent(
                        persona = effect.persona,
                        appLabel = effect.appLabel,
                        usedTodayMinutes = usedMinutes,
                        purposes = purposes,
                        onFocusChanged = setInputFocus,
                        onConfirm = { purpose, mins ->
                            dispatch(SessionEvent.SubmitCheckIn(purpose, mins, System.currentTimeMillis()))
                        },
                        onNeverMind = {
                            dispatch(SessionEvent.NeverMind(System.currentTimeMillis()))
                        },
                    )
                }
            }
            is SessionEffect.ShowWarningBanner -> {
                overlay.show(fullScreen = false, focusableForInput = false) {
                    TimeUpBannerContent(message = effect.message, isWarning = true) {
                        overlay.hide()
                    }
                }
            }
            is SessionEffect.ShowGentleExpiry -> {
                overlay.show(fullScreen = false, focusableForInput = false) {
                    TimeUpBannerContent(message = effect.message, isWarning = false) {
                        overlay.hide()
                    }
                }
            }
            is SessionEffect.ShowFirmExpiryOverlay -> {
                overlay.show(fullScreen = true, focusableForInput = true) { setInputFocus ->
                    TimeUpOverlayContent(
                        message = effect.message,
                        canExtend = effect.canExtend,
                        onFocusChanged = setInputFocus,
                        onExtend = { mins, reason ->
                            dispatch(SessionEvent.RequestExtension(mins, reason, System.currentTimeMillis()))
                        },
                        onGoHome = {
                            dispatch(SessionEvent.ReturnHomeConfirmed(System.currentTimeMillis()))
                        },
                    )
                }
            }
            is SessionEffect.ShowCooldownOverlay -> {
                overlay.show(fullScreen = true, focusableForInput = false) {
                    TimeUpOverlayContent(
                        message = effect.message,
                        canExtend = false,
                        onFocusChanged = {},
                        onExtend = { _, _ -> },
                        onGoHome = {
                            dispatch(SessionEvent.ReturnHomeConfirmed(System.currentTimeMillis()))
                        },
                    )
                }
            }
            is SessionEffect.FailOpen, is SessionEffect.ValidationError -> Unit
        }
    }

    private fun buildFgsNotification(): Notification = NotificationCompat.Builder(this, DojoApplication.CHANNEL_FGS)
        .setSmallIcon(android.R.drawable.ic_menu_compass)
        .setContentTitle("Dojo is active")
        .setContentText("Checking foreground apps only while unlocked.")
        .setOngoing(true)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .build()

    private fun postNudgeNotification(title: String, body: String) {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val n = NotificationCompat.Builder(this, DojoApplication.CHANNEL_NUDGE)
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .build()
        runCatching { manager.notify(NUDGE_ID, n) }
    }

    companion object {
        private const val POLL_INTERVAL_MS = 1_500L
        private const val NOTIFICATION_ID = 1001
        private const val NUDGE_ID = 1002
    }
}
`,
  },
];
