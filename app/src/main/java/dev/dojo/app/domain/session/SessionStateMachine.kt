package dev.dojo.app.domain.session

import dev.dojo.app.domain.allowlist.AllowList
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.persona.PersonaCopy

enum class SessionState {
    IDLE,
    ASKING,
    ACTIVE,
    WARNING,
    EXPIRED,
    COOLDOWN,
}

data class ManagedApp(
    val packageName: String,
    val label: String,
    val enabled: Boolean,
    val persona: Persona,
    val purposes: List<String>,
    val dailyBudgetMinutes: Int? = null,
)

data class SessionSnapshot(
    val state: SessionState = SessionState.IDLE,
    val packageName: String? = null,
    val appLabel: String? = null,
    val persona: Persona? = null,
    val purpose: String? = null,
    val startedAtMs: Long? = null,
    val allocatedMinutes: Int? = null,
    val warningAtMs: Long? = null,
    val expiresAtMs: Long? = null,
    val cooldownUntilMs: Long? = null,
    val leftForegroundAtMs: Long? = null,
    val extensionUsed: Boolean = false,
    val extensionMinutes: Int = 0,
    val extensionReason: String? = null,
    val lastUpdatedAtMs: Long = 0L,
)

sealed interface SessionEvent {
    data class AppForegrounded(
        val packageName: String?,
        val appConfig: ManagedApp?,
        val nowMs: Long,
        val monitoringEnabled: Boolean,
        val usedTodayMinutes: Int = 0,
    ) : SessionEvent

    data class AppBackgrounded(
        val packageName: String,
        val nowMs: Long,
    ) : SessionEvent

    data class SubmitCheckIn(
        val purpose: String,
        val durationMinutes: Int,
        val nowMs: Long,
    ) : SessionEvent

    data class NeverMind(val nowMs: Long) : SessionEvent
    data class TimerFired(val nowMs: Long) : SessionEvent

    data class RequestExtension(
        val additionalMinutes: Int,
        val reason: String,
        val nowMs: Long,
    ) : SessionEvent

    data class EmergencyUnlock(
        val sentence: String,
        val unlocksUsedToday: Int,
        val nowMs: Long,
    ) : SessionEvent

    data class ReturnHomeConfirmed(val nowMs: Long) : SessionEvent

    data class ResumeAfterRestart(
        val foregroundPackage: String?,
        val nowMs: Long,
    ) : SessionEvent

    data class ScreenOff(val nowMs: Long) : SessionEvent
    data class StopMonitoring(val nowMs: Long) : SessionEvent
}

enum class TimerReason { WARNING, EXPIRE, COOLDOWN_END }

sealed interface SessionEffect {
    data class ShowCheckIn(
        val packageName: String,
        val appLabel: String,
        val persona: Persona,
    ) : SessionEffect

    data object HideOverlay : SessionEffect
    data class ScheduleTimer(val delayMs: Long, val reason: TimerReason) : SessionEffect
    data object CancelTimer : SessionEffect
    data class ShowWarningBanner(val message: String, val persona: Persona) : SessionEffect
    data class ShowGentleExpiry(val message: String) : SessionEffect
    data class ShowFirmExpiryOverlay(val message: String, val canExtend: Boolean) : SessionEffect
    data class ShowCooldownOverlay(
        val packageName: String,
        val appLabel: String,
        val message: String,
        val remainingMs: Long,
    ) : SessionEffect

    data object GoHome : SessionEffect
    data class PostNotification(val title: String, val body: String) : SessionEffect
    data class RecordUsage(
        val packageName: String,
        val appLabel: String,
        val persona: Persona,
        val durationMs: Long,
        val plannedMinutes: Int,
        val purpose: String?,
        val extensionMinutes: Int,
        val extensionReason: String?,
        val startedAtMs: Long,
        val endedAtMs: Long,
    ) : SessionEffect

    data class RecordEmergencyUnlock(
        val packageName: String,
        val appLabel: String,
        val sentence: String,
        val unlockedAtMs: Long,
    ) : SessionEffect

    data class FailOpen(val reason: String) : SessionEffect
    data class ValidationError(val message: String) : SessionEffect
}

data class TransitionResult(
    val snapshot: SessionSnapshot,
    val effects: List<SessionEffect>,
    val nextWakeDelayMs: Long?,
)

object SessionStateMachine {
    const val GRACE_PERIOD_MS = 30_000L
    const val WARNING_LEAD_MS = 60_000L
    const val MAX_EXTENSION_MINUTES = 5
    const val SHIFU_COOLDOWN_MS = 15 * 60_000L
    const val MIN_DURATION_MINUTES = 1
    const val MAX_CUSTOM_DURATION_MINUTES = 180

    fun reduce(current: SessionSnapshot, event: SessionEvent): TransitionResult = when (event) {
        is SessionEvent.StopMonitoring -> {
            val effects = mutableListOf<SessionEffect>(
                SessionEffect.HideOverlay,
                SessionEffect.CancelTimer,
            )
            recordIfStarted(current, event.nowMs)?.let { effects += it }
            finish(SessionSnapshot(lastUpdatedAtMs = event.nowMs), effects, event.nowMs)
        }

        is SessionEvent.ScreenOff -> {
            if (current.state == SessionState.IDLE) {
                finish(current, listOf(SessionEffect.CancelTimer), event.nowMs)
            } else {
                finish(
                    current.copy(leftForegroundAtMs = current.leftForegroundAtMs ?: event.nowMs),
                    listOf(SessionEffect.HideOverlay, SessionEffect.CancelTimer),
                    event.nowMs,
                )
            }
        }

        is SessionEvent.AppBackgrounded -> {
            if (current.state == SessionState.IDLE || current.packageName != event.packageName) {
                finish(current, emptyList(), event.nowMs)
            } else {
                finish(
                    current.copy(leftForegroundAtMs = event.nowMs),
                    listOf(SessionEffect.HideOverlay),
                    event.nowMs,
                )
            }
        }

        is SessionEvent.AppForegrounded -> handleForeground(current, event)
        is SessionEvent.SubmitCheckIn -> handleSubmit(current, event)
        is SessionEvent.NeverMind -> finish(
            SessionSnapshot(lastUpdatedAtMs = event.nowMs),
            listOf(SessionEffect.HideOverlay, SessionEffect.CancelTimer, SessionEffect.GoHome),
            event.nowMs,
        )
        is SessionEvent.TimerFired -> handleTimer(current, event.nowMs)
        is SessionEvent.RequestExtension -> handleExtension(current, event)
        is SessionEvent.EmergencyUnlock -> handleEmergencyUnlock(current, event)
        is SessionEvent.ReturnHomeConfirmed -> handleReturnHome(current, event.nowMs)
        is SessionEvent.ResumeAfterRestart -> handleRestart(current, event)
    }

    private fun handleForeground(
        current: SessionSnapshot,
        event: SessionEvent.AppForegrounded,
    ): TransitionResult {
        if (!event.monitoringEnabled) {
            return finish(
                current,
                listOf(SessionEffect.HideOverlay, SessionEffect.CancelTimer),
                event.nowMs,
            )
        }

        if (event.packageName.isNullOrBlank()) {
            return finish(
                current,
                listOf(SessionEffect.HideOverlay, SessionEffect.FailOpen("Unknown foreground app.")),
                event.nowMs,
            )
        }

        if (AllowList.isProtected(event.packageName)) {
            val next = if (current.packageName != null && current.state != SessionState.COOLDOWN) {
                current.copy(leftForegroundAtMs = current.leftForegroundAtMs ?: event.nowMs)
            } else current
            return finish(next, listOf(SessionEffect.HideOverlay), event.nowMs)
        }

        if (
            current.state == SessionState.COOLDOWN &&
            current.packageName == event.packageName &&
            current.cooldownUntilMs != null &&
            event.nowMs < current.cooldownUntilMs
        ) {
            val remainingMs = current.cooldownUntilMs - event.nowMs
            return finish(
                current.copy(leftForegroundAtMs = null),
                listOf(
                    SessionEffect.ShowCooldownOverlay(
                        packageName = event.packageName,
                        appLabel = current.appLabel ?: event.appConfig?.label ?: event.packageName,
                        message = PersonaCopy.cooldownPrompt(PersonaCopy.formatDurationMs(remainingMs)),
                        remainingMs = remainingMs,
                    ),
                    SessionEffect.ScheduleTimer(remainingMs, TimerReason.COOLDOWN_END),
                ),
                event.nowMs,
            )
        }

        val config = event.appConfig
        if (config == null || !config.enabled) {
            val next = if (current.packageName != null && current.state != SessionState.IDLE) {
                current.copy(leftForegroundAtMs = current.leftForegroundAtMs ?: event.nowMs)
            } else current
            return finish(next, listOf(SessionEffect.HideOverlay), event.nowMs)
        }

        // Same controlled app returned: honor <30s grace period without re-asking.
        if (current.packageName == config.packageName && current.state != SessionState.IDLE) {
            val awayMs = current.leftForegroundAtMs?.let { (event.nowMs - it).coerceAtLeast(0L) } ?: 0L
            if (current.state == SessionState.ASKING) {
                return finish(
                    current.copy(leftForegroundAtMs = null),
                    listOf(SessionEffect.ShowCheckIn(config.packageName, config.label, current.persona ?: config.persona)),
                    event.nowMs,
                )
            }
            if (awayMs < GRACE_PERIOD_MS) {
                if (current.state == SessionState.ACTIVE || current.state == SessionState.WARNING) {
                    val resumed = buildActiveOrWarning(
                        current.copy(leftForegroundAtMs = null),
                        current.expiresAtMs ?: event.nowMs,
                        event.nowMs,
                    )
                    return finish(resumed.first, resumed.second, event.nowMs)
                }
                if (current.state == SessionState.EXPIRED) {
                    val persona = current.persona ?: config.persona
                    val msg = PersonaCopy.expiredPrompt(persona, config.label, current.allocatedMinutes ?: 0)
                    val effect = if (persona == Persona.SENPAI) {
                        SessionEffect.ShowGentleExpiry(msg)
                    } else {
                        SessionEffect.ShowFirmExpiryOverlay(msg, canExtend = !current.extensionUsed)
                    }
                    return finish(current.copy(leftForegroundAtMs = null), listOf(effect), event.nowMs)
                }
            }
        }

        val effects = mutableListOf<SessionEffect>()
        if (current.state == SessionState.ACTIVE || current.state == SessionState.WARNING || current.state == SessionState.EXPIRED) {
            val endAt = current.leftForegroundAtMs ?: event.nowMs
            recordIfStarted(current, endAt)?.let { effects += it }
        }

        // Daily time budget enforcement (Phase 2)
        val budget = config.dailyBudgetMinutes
        if (budget != null && budget > 0 && event.usedTodayMinutes >= budget) {
            if (config.persona == Persona.SHIFU) {
                val cooldownUntil = event.nowMs + SHIFU_COOLDOWN_MS
                val msg = PersonaCopy.budgetExceededPrompt(config.label, budget)
                effects += SessionEffect.ShowCooldownOverlay(
                    packageName = config.packageName,
                    appLabel = config.label,
                    message = msg,
                    remainingMs = SHIFU_COOLDOWN_MS,
                )
                effects += SessionEffect.ScheduleTimer(SHIFU_COOLDOWN_MS, TimerReason.COOLDOWN_END)
                return finish(
                    SessionSnapshot(
                        state = SessionState.COOLDOWN,
                        packageName = config.packageName,
                        appLabel = config.label,
                        persona = Persona.SHIFU,
                        cooldownUntilMs = cooldownUntil,
                        lastUpdatedAtMs = event.nowMs,
                    ),
                    effects,
                    event.nowMs,
                )
            } else {
                effects += SessionEffect.PostNotification(
                    "${config.label} daily budget reached",
                    "You've used ${event.usedTodayMinutes}m of your ${budget}m budget today.",
                )
            }
        }

        effects += SessionEffect.CancelTimer
        effects += SessionEffect.ShowCheckIn(config.packageName, config.label, config.persona)

        return finish(
            SessionSnapshot(
                state = SessionState.ASKING,
                packageName = config.packageName,
                appLabel = config.label,
                persona = config.persona,
                lastUpdatedAtMs = event.nowMs,
            ),
            effects,
            event.nowMs,
        )
    }

    private fun handleSubmit(
        current: SessionSnapshot,
        event: SessionEvent.SubmitCheckIn,
    ): TransitionResult {
        if (current.state != SessionState.ASKING || current.packageName == null) {
            return finish(current, emptyList(), event.nowMs)
        }
        val trimmed = event.purpose.trim()
        if (trimmed.isEmpty()) {
            return finish(
                current,
                listOf(SessionEffect.ValidationError("Choose or type a purpose before starting.")),
                event.nowMs,
            )
        }
        if (event.durationMinutes !in MIN_DURATION_MINUTES..MAX_CUSTOM_DURATION_MINUTES) {
            return finish(
                current,
                listOf(SessionEffect.ValidationError("Enter a duration between $MIN_DURATION_MINUTES and $MAX_CUSTOM_DURATION_MINUTES minutes.")),
                event.nowMs,
            )
        }
        val expiresAtMs = event.nowMs + event.durationMinutes * 60_000L
        val nextBase = current.copy(
            purpose = trimmed,
            startedAtMs = event.nowMs,
            allocatedMinutes = event.durationMinutes,
            leftForegroundAtMs = null,
            extensionUsed = false,
            extensionMinutes = 0,
            extensionReason = null,
        )
        val built = buildActiveOrWarning(nextBase, expiresAtMs, event.nowMs)
        return finish(built.first, built.second, event.nowMs)
    }

    private fun handleTimer(current: SessionSnapshot, nowMs: Long): TransitionResult {
        if (current.state == SessionState.COOLDOWN) {
            val until = current.cooldownUntilMs ?: nowMs
            return if (nowMs >= until) {
                finish(
                    SessionSnapshot(lastUpdatedAtMs = nowMs),
                    listOf(SessionEffect.HideOverlay, SessionEffect.CancelTimer),
                    nowMs,
                )
            } else {
                finish(current, emptyList(), nowMs)
            }
        }
        if ((current.state == SessionState.ACTIVE || current.state == SessionState.WARNING) && current.expiresAtMs != null) {
            val built = buildActiveOrWarning(current, current.expiresAtMs, nowMs)
            return finish(built.first, built.second, nowMs)
        }
        return finish(current, emptyList(), nowMs)
    }

    private fun handleExtension(
        current: SessionSnapshot,
        event: SessionEvent.RequestExtension,
    ): TransitionResult {
        if (current.state != SessionState.EXPIRED || current.persona != Persona.SENSEI) {
            return finish(current, listOf(SessionEffect.ValidationError("Extensions are only available on Sensei time-up.")), event.nowMs)
        }
        if (current.extensionUsed) {
            return finish(current, listOf(SessionEffect.ValidationError("Only one extension is allowed per session.")), event.nowMs)
        }
        val trimmedReason = event.reason.trim()
        if (trimmedReason.length < 3) {
            return finish(current, listOf(SessionEffect.ValidationError("Write a short reason (at least 3 characters) to extend.")), event.nowMs)
        }
        if (event.additionalMinutes !in 1..MAX_EXTENSION_MINUTES) {
            return finish(current, listOf(SessionEffect.ValidationError("Extension must be between 1 and $MAX_EXTENSION_MINUTES minutes.")), event.nowMs)
        }
        val newExpiresAtMs = event.nowMs + event.additionalMinutes * 60_000L
        val nextBase = current.copy(
            allocatedMinutes = (current.allocatedMinutes ?: 0) + event.additionalMinutes,
            extensionUsed = true,
            extensionMinutes = event.additionalMinutes,
            extensionReason = trimmedReason,
            leftForegroundAtMs = null,
        )
        val built = buildActiveOrWarning(nextBase, newExpiresAtMs, event.nowMs)
        return finish(built.first, built.second, event.nowMs)
    }

    private fun handleEmergencyUnlock(
        current: SessionSnapshot,
        event: SessionEvent.EmergencyUnlock,
    ): TransitionResult {
        if (current.state != SessionState.COOLDOWN || current.packageName == null) {
            return finish(current, emptyList(), event.nowMs)
        }
        if (event.unlocksUsedToday >= PersonaCopy.EMERGENCY_UNLOCK_MAX_PER_DAY) {
            return finish(
                current,
                listOf(SessionEffect.ValidationError("Daily emergency unlock limit reached (${PersonaCopy.EMERGENCY_UNLOCK_MAX_PER_DAY}/day).")),
                event.nowMs,
            )
        }
        val matches = event.sentence.trim().equals(PersonaCopy.SHIFU_COMMITMENT_SENTENCE, ignoreCase = true)
        if (!matches) {
            return finish(
                current,
                listOf(SessionEffect.ValidationError("Type the exact commitment sentence to unlock.")),
                event.nowMs,
            )
        }
        val pkg = current.packageName
        val label = current.appLabel ?: pkg
        return finish(
            SessionSnapshot(lastUpdatedAtMs = event.nowMs),
            listOf(
                SessionEffect.RecordEmergencyUnlock(pkg, label, event.sentence.trim(), event.nowMs),
                SessionEffect.HideOverlay,
                SessionEffect.CancelTimer,
            ),
            event.nowMs,
        )
    }

    private fun handleReturnHome(current: SessionSnapshot, nowMs: Long): TransitionResult {
        if (current.state == SessionState.COOLDOWN) {
            return finish(
                current.copy(leftForegroundAtMs = nowMs),
                listOf(SessionEffect.HideOverlay, SessionEffect.GoHome),
                nowMs,
            )
        }
        val effects = mutableListOf<SessionEffect>(
            SessionEffect.HideOverlay,
            SessionEffect.CancelTimer,
            SessionEffect.GoHome,
        )
        recordIfStarted(current, nowMs)?.let { effects += it }
        return finish(SessionSnapshot(lastUpdatedAtMs = nowMs), effects, nowMs)
    }

    private fun handleRestart(
        current: SessionSnapshot,
        event: SessionEvent.ResumeAfterRestart,
    ): TransitionResult {
        if (current.state == SessionState.IDLE) return finish(current, emptyList(), event.nowMs)

        if (current.state == SessionState.COOLDOWN && current.cooldownUntilMs != null) {
            if (event.nowMs >= current.cooldownUntilMs) {
                return finish(SessionSnapshot(lastUpdatedAtMs = event.nowMs), listOf(SessionEffect.HideOverlay), event.nowMs)
            }
            val remaining = current.cooldownUntilMs - event.nowMs
            val effects = mutableListOf<SessionEffect>(SessionEffect.ScheduleTimer(remaining, TimerReason.COOLDOWN_END))
            if (event.foregroundPackage == current.packageName && current.packageName != null) {
                effects += SessionEffect.ShowCooldownOverlay(
                    packageName = current.packageName,
                    appLabel = current.appLabel ?: current.packageName,
                    message = PersonaCopy.cooldownPrompt(PersonaCopy.formatDurationMs(remaining)),
                    remainingMs = remaining,
                )
            }
            return finish(current, effects, event.nowMs)
        }

        if ((current.state == SessionState.ACTIVE || current.state == SessionState.WARNING) && current.expiresAtMs != null) {
            val built = buildActiveOrWarning(current, current.expiresAtMs, event.nowMs)
            return finish(built.first, built.second, event.nowMs)
        }
        return finish(current, emptyList(), event.nowMs)
    }

    private fun buildActiveOrWarning(
        base: SessionSnapshot,
        expiresAtMs: Long,
        nowMs: Long,
    ): Pair<SessionSnapshot, List<SessionEffect>> {
        val remainingMs = expiresAtMs - nowMs
        val persona = base.persona ?: Persona.SENSEI
        val pkg = base.packageName ?: ""
        val appLabel = base.appLabel ?: pkg.ifBlank { "app" }

        if (remainingMs <= 0L) {
            if (persona == Persona.SHIFU) {
                val cooldownUntil = nowMs + SHIFU_COOLDOWN_MS
                val msg = PersonaCopy.expiredPrompt(persona, appLabel, base.allocatedMinutes ?: 0)
                val effects = mutableListOf<SessionEffect>()
                recordIfStarted(base, nowMs)?.let { effects += it }
                effects += SessionEffect.ShowCooldownOverlay(
                    packageName = pkg,
                    appLabel = appLabel,
                    message = msg,
                    remainingMs = SHIFU_COOLDOWN_MS,
                )
                effects += SessionEffect.ScheduleTimer(SHIFU_COOLDOWN_MS, TimerReason.COOLDOWN_END)
                return base.copy(
                    state = SessionState.COOLDOWN,
                    warningAtMs = null,
                    expiresAtMs = expiresAtMs,
                    cooldownUntilMs = cooldownUntil,
                ) to effects
            }
            val msg = PersonaCopy.expiredPrompt(persona, appLabel, base.allocatedMinutes ?: 0)
            val effects = if (persona == Persona.SENPAI) {
                listOf(
                    SessionEffect.ShowGentleExpiry(msg),
                    SessionEffect.PostNotification("$appLabel — time's up", msg),
                    SessionEffect.CancelTimer,
                )
            } else {
                listOf(
                    SessionEffect.ShowFirmExpiryOverlay(msg, canExtend = !base.extensionUsed),
                    SessionEffect.CancelTimer,
                )
            }
            return base.copy(
                state = SessionState.EXPIRED,
                warningAtMs = null,
                expiresAtMs = expiresAtMs,
            ) to effects
        }

        if (remainingMs <= WARNING_LEAD_MS) {
            val msg = PersonaCopy.warningPrompt(persona)
            return base.copy(
                state = SessionState.WARNING,
                warningAtMs = null,
                expiresAtMs = expiresAtMs,
            ) to listOf(
                SessionEffect.HideOverlay,
                SessionEffect.ShowWarningBanner(msg, persona),
                SessionEffect.PostNotification("$appLabel — 1 min left", msg),
                SessionEffect.ScheduleTimer(remainingMs, TimerReason.EXPIRE),
            )
        }

        val warningAtMs = expiresAtMs - WARNING_LEAD_MS
        return base.copy(
            state = SessionState.ACTIVE,
            warningAtMs = warningAtMs,
            expiresAtMs = expiresAtMs,
        ) to listOf(
            SessionEffect.HideOverlay,
            SessionEffect.ScheduleTimer(warningAtMs - nowMs, TimerReason.WARNING),
        )
    }

    private fun recordIfStarted(snapshot: SessionSnapshot, endMs: Long): SessionEffect.RecordUsage? {
        val pkg = snapshot.packageName ?: return null
        val start = snapshot.startedAtMs ?: return null
        if (endMs <= start) return null
        return SessionEffect.RecordUsage(
            packageName = pkg,
            appLabel = snapshot.appLabel ?: pkg,
            persona = snapshot.persona ?: Persona.SENSEI,
            durationMs = endMs - start,
            plannedMinutes = snapshot.allocatedMinutes ?: 0,
            purpose = snapshot.purpose,
            extensionMinutes = snapshot.extensionMinutes,
            extensionReason = snapshot.extensionReason,
            startedAtMs = start,
            endedAtMs = endMs,
        )
    }

    private fun finish(
        snapshot: SessionSnapshot,
        effects: List<SessionEffect>,
        nowMs: Long,
    ): TransitionResult {
        val nextWake = when {
            snapshot.state == SessionState.ACTIVE && snapshot.warningAtMs != null ->
                (snapshot.warningAtMs - nowMs).coerceAtLeast(0L)
            (snapshot.state == SessionState.ACTIVE || snapshot.state == SessionState.WARNING) && snapshot.expiresAtMs != null ->
                (snapshot.expiresAtMs - nowMs).coerceAtLeast(0L)
            snapshot.state == SessionState.COOLDOWN && snapshot.cooldownUntilMs != null ->
                (snapshot.cooldownUntilMs - nowMs).coerceAtLeast(0L)
            else -> null
        }
        return TransitionResult(
            snapshot = snapshot.copy(lastUpdatedAtMs = nowMs),
            effects = effects,
            nextWakeDelayMs = nextWake,
        )
    }
}
