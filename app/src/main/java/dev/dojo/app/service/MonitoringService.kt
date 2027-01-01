package dev.dojo.app.service

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import dev.dojo.app.DojoApplication
import dev.dojo.app.R
import dev.dojo.app.data.calendar.CalendarReader
import dev.dojo.app.data.db.ActiveSessionEntity
import dev.dojo.app.data.db.EmergencyUnlockEntity
import dev.dojo.app.data.db.SessionHistoryV2Entity
import dev.dojo.app.domain.persona.DefaultPurposes
import dev.dojo.app.domain.persona.PersonaCopy
import dev.dojo.app.domain.planner.TodayPlanner
import dev.dojo.app.domain.session.SessionEffect
import dev.dojo.app.domain.session.SessionEvent
import dev.dojo.app.domain.session.SessionSnapshot
import dev.dojo.app.domain.session.SessionState
import dev.dojo.app.domain.session.SessionStateMachine
import dev.dojo.app.ui.overlay.CheckInOverlayContent
import dev.dojo.app.ui.overlay.ShifuCooldownOverlayContent
import dev.dojo.app.ui.overlay.TimeUpBannerContent
import dev.dojo.app.ui.overlay.TimeUpOverlayContent
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class MonitoringService : LifecycleService() {
    private lateinit var app: DojoApplication
    private lateinit var reader: UsageEventsReader
    private lateinit var calendarReader: CalendarReader
    private lateinit var overlay: OverlayController

    private val stateMutex = Mutex()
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
                        syncPollingMode()
                    }
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        app = application as DojoApplication
        reader = UsageEventsReader(this)
        calendarReader = CalendarReader(this)
        overlay = OverlayController(this)

        startForeground(NOTIFICATION_ID, buildFgsNotification())

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        ContextCompat.registerReceiver(
            this,
            screenReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )

        lifecycleScope.launch {
            stateMutex.withLock {
                currentSnapshot = app.database.dao().getActiveSession()?.toSnapshot() ?: SessionSnapshot()
            }
            dispatch(SessionEvent.ResumeAfterRestart(lastForegroundPkg, System.currentTimeMillis()))
            syncPollingMode()
        }

        // Phase 4: react to optional Accessibility window events so idle polling stops completely.
        lifecycleScope.launch {
            AccessibilityBridge.isConnected.collect {
                syncPollingMode()
            }
        }

        lifecycleScope.launch {
            AccessibilityBridge.windowOpenedEvents.collect { pkg ->
                if (!isScreenInteractive || !isUnlocked()) return@collect
                val enabled = app.preferences.monitoringEnabled.first()
                if (!enabled) return@collect
                handleForegroundTransition(pkg, System.currentTimeMillis())
                // Start session-scoped usage-event polling so we detect when the user leaves the controlled app.
                startPollingLoop()
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        if (intent?.action == ACTION_STOP) {
            dispatch(SessionEvent.StopMonitoring(System.currentTimeMillis()))
            stopSelf()
            return START_NOT_STICKY
        }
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

    /**
     * Phase 4 polling policy:
     * - Screen off/locked -> never poll.
     * - Accessibility connected & session IDLE -> stop idle polling (window events wake us!).
     * - Accessibility connected & session ACTIVE/ASKING/WARNING/EXPIRED/COOLDOWN -> poll usage events
     *   ONLY to detect leaving the controlled app (since Accessibility is scoped strictly to controlled apps).
     * - Accessibility NOT connected -> fallback to Phase 1–3 delta polling every 1.5s while unlocked.
     */
    private fun syncPollingMode() {
        if (!isScreenInteractive || !isUnlocked()) {
            pollJob?.cancel()
            return
        }
        val a11yActive = AccessibilityBridge.isConnected.value
        val sessionActive = currentSnapshot.state != SessionState.IDLE
        if (a11yActive && !sessionActive) {
            pollJob?.cancel()
        } else {
            startPollingLoop()
        }
    }

    private fun startPollingLoop() {
        if (pollJob?.isActive == true) return
        pollJob = lifecycleScope.launch {
            while (isScreenInteractive && isUnlocked()) {
                val a11yActive = AccessibilityBridge.isConnected.value
                if (a11yActive && currentSnapshot.state == SessionState.IDLE) {
                    // Session ended while Accessibility is active — stop polling until next window event.
                    break
                }

                val now = System.currentTimeMillis()
                val enabled = app.preferences.monitoringEnabled.first()
                if (enabled) {
                    val cursor = app.preferences.getLastEventCursorMs()
                    val result = reader.pollForegroundChange(cursor, now)
                    app.preferences.setLastEventCursorMs(result.newCursorMs)
                    app.preferences.recordHeartbeat(now)

                    val pkg = result.packageName
                    if (pkg != null && pkg != lastForegroundPkg) {
                        handleForegroundTransition(pkg, now)
                    }
                }
                delay(POLL_INTERVAL_MS)
            }
        }
    }

    private suspend fun handleForegroundTransition(pkg: String, now: Long) {
        if (pkg == lastForegroundPkg && currentSnapshot.state != SessionState.IDLE) return
        val previous = lastForegroundPkg
        lastForegroundPkg = pkg
        if (previous != null && previous != pkg) {
            dispatch(SessionEvent.AppBackgrounded(previous, now))
        }

        val entity = app.database.dao().getManagedApp(pkg)
        val managed = if (entity != null && entity.enabled) {
            val base = entity.toDomain()
            val focusRules = app.database.dao().getAllFocusBlocks().map { it.toDomain() }
            val activeCalTitles = if (calendarReader.hasReadPermission()) {
                calendarReader.readEvents(now - 60_000L, now + 60_000L).map { it.title }
            } else {
                emptyList()
            }
            val effectivePersona = TodayPlanner.resolveEffectivePersona(
                packageName = pkg,
                basePersona = base.persona,
                rules = focusRules,
                activeCalendarTitles = activeCalTitles,
                nowMs = now,
            )
            base.copy(persona = effectivePersona)
        } else {
            entity?.toDomain()
        }

        val usedToday = if (managed?.enabled == true) reader.todayUsageMinutes(pkg) else 0
        dispatch(
            SessionEvent.AppForegrounded(
                packageName = pkg,
                appConfig = managed,
                nowMs = now,
                monitoringEnabled = true,
                usedTodayMinutes = usedToday,
            )
        )
    }

    private fun dispatch(event: SessionEvent) {
        lifecycleScope.launch {
            val effects = stateMutex.withLock {
                val result = SessionStateMachine.reduce(currentSnapshot, event)
                currentSnapshot = result.snapshot
                app.database.dao().saveActiveSession(ActiveSessionEntity.fromSnapshot(currentSnapshot))
                result.effects
            }
            effects.forEach { handleEffect(it) }
            syncPollingMode()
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
                val dateKey = Instant.ofEpochMilli(effect.startedAtMs)
                    .atZone(ZoneId.systemDefault())
                    .toLocalDate()
                    .toString()
                val actualMinutes = ((effect.durationMs + 30_000L) / 60_000L).toInt().coerceAtLeast(1)
                val outcome = if (effect.plannedMinutes > 0 && actualMinutes <= effect.plannedMinutes) "KEPT" else "OVERRUN"
                app.database.dao().insertSessionHistory(
                    SessionHistoryV2Entity(
                        dateKey = dateKey,
                        packageName = effect.packageName,
                        appLabel = effect.appLabel,
                        personaName = effect.persona.name,
                        purpose = effect.purpose.orEmpty().ifBlank { "Unspecified" },
                        plannedMinutes = effect.plannedMinutes,
                        actualMinutes = actualMinutes,
                        outcome = outcome,
                        extensionMinutes = effect.extensionMinutes,
                        extensionReason = effect.extensionReason,
                        startedAtMs = effect.startedAtMs,
                        endedAtMs = effect.endedAtMs,
                    )
                )
            }
            is SessionEffect.RecordEmergencyUnlock -> {
                val dateKey = LocalDate.now().toString()
                app.database.dao().insertEmergencyUnlock(
                    EmergencyUnlockEntity(
                        dateKey = dateKey,
                        packageName = effect.packageName,
                        appLabel = effect.appLabel,
                        sentence = effect.sentence,
                        unlockedAtMs = effect.unlockedAtMs,
                    )
                )
            }
            is SessionEffect.ShowCheckIn -> {
                val usedMinutes = reader.todayUsageMinutes(effect.packageName)
                val entity = app.database.dao().getManagedApp(effect.packageName)
                val purposes = entity?.toDomain()?.purposes ?: DefaultPurposes.forPackage(effect.packageName)
                val nextDeadlineText = nextOpenTaskDeadlineText()
                overlay.show(fullScreen = true, focusableForInput = true) { setInputFocus ->
                    CheckInOverlayContent(
                        persona = effect.persona,
                        appLabel = effect.appLabel,
                        usedTodayMinutes = usedMinutes,
                        nextDeadlineText = nextDeadlineText,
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
                val todayKey = LocalDate.now().toString()
                val unlocksToday = app.database.dao().countEmergencyUnlocksForDate(todayKey)
                val remainingLabel = PersonaCopy.formatDurationMs(effect.remainingMs)
                overlay.show(fullScreen = true, focusableForInput = true) { setInputFocus ->
                    ShifuCooldownOverlayContent(
                        appLabel = effect.appLabel,
                        remainingLabel = remainingLabel,
                        unlocksUsedToday = unlocksToday,
                        onFocusChanged = setInputFocus,
                        onGoHome = {
                            dispatch(SessionEvent.ReturnHomeConfirmed(System.currentTimeMillis()))
                        },
                        onEmergencyUnlock = { sentence ->
                            dispatch(
                                SessionEvent.EmergencyUnlock(
                                    sentence = sentence,
                                    unlocksUsedToday = unlocksToday,
                                    nowMs = System.currentTimeMillis(),
                                )
                            )
                        },
                    )
                }
            }
            is SessionEffect.FailOpen, is SessionEffect.ValidationError -> Unit
        }
    }

    private suspend fun nextOpenTaskDeadlineText(): String? {
        val now = System.currentTimeMillis()
        val nextTask = app.database.dao().getAllTasks()
            .filter { !it.completed && it.deadlineMs >= now }
            .minByOrNull { it.deadlineMs } ?: return null
        val time = Instant.ofEpochMilli(nextTask.deadlineMs)
            .atZone(ZoneId.systemDefault())
            .format(DateTimeFormatter.ofPattern("EEE HH:mm"))
        return "${nextTask.title} ($time)"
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
        const val ACTION_STOP = "dev.dojo.app.ACTION_STOP_MONITORING"
        private const val POLL_INTERVAL_MS = 1_500L
        private const val NOTIFICATION_ID = 1001
        private const val NUDGE_ID = 1002
    }
}
