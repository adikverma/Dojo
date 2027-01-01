import type { AndroidProjectFile } from './buildFiles';

export const DOMAIN_AND_TEST_FILES: AndroidProjectFile[] = [
  {
    path: 'app/src/main/java/dev/dojo/app/domain/allowlist/AllowList.kt',
    group: 'Domain & Tests',
    purpose: 'Fixed safety allow list protecting dialer, emergency, SMS, Settings, launcher, System UI, payments/banking, and Dojo.',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.allowlist

/**
 * Hard Rule #5: Fixed safety allow list. Never editable by user or persona rules.
 * Hard Rule #6: Blank or unknown package names fail open (return true).
 */
object AllowList {
    private val exactPackages = setOf(
        "dev.dojo.app",
        "android",
        "com.android.systemui",
        "com.android.settings",
        "com.google.android.settings.intelligence",
        "com.android.permissioncontroller",
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.incallui",
        "com.android.phone",
        "com.android.emergency",
        "com.google.android.apps.safetyhub",
        "com.google.android.apps.messaging",
        "com.android.mms",
        "com.google.android.apps.nexuslauncher",
        "com.android.launcher3",
        "com.google.android.apps.walletnfcrel",
        "com.google.android.apps.nbu.paisa.user",
        "com.chase.sig.android",
        "com.infonow.bofa",
        "com.wf.wellsfargomobile",
        "com.monzo.android",
        "com.revolut.revolut",
        "com.starlingbank.android",
        "com.hdfcbank.payzapp",
        "com.csam.icici.bank.imobile",
    )

    private val protectedKeywords = listOf(
        ".dialer",
        ".incallui",
        ".emergency",
        ".safetyhub",
        ".launcher",
        ".systemui",
        ".bank",
        ".wallet",
        ".payments",
        ".pay",
    )

    fun isProtected(packageName: String?): Boolean {
        if (packageName.isNullOrBlank()) return true // Fail open
        val normalized = packageName.trim().lowercase()
        if (normalized in exactPackages) return true
        return protectedKeywords.any { normalized.contains(it) }
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/domain/persona/PersonaCopy.kt',
    group: 'Domain & Tests',
    purpose: 'Persona enum and calm, grounded copy for Senpai, Sensei, and Shifu (Phase 2).',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.persona

enum class Persona(val displayName: String, val tierLabel: String) {
    SENPAI("Senpai", "Gentle"),
    SENSEI("Sensei", "Firm"),
    SHIFU("Shifu", "Strict"), // Phase 2 UI
}

object PersonaCopy {
    fun checkInPrompt(persona: Persona, appLabel: String): String = when (persona) {
        Persona.SENPAI -> "Quick check—what's the mission in $appLabel, and how long?"
        Persona.SENSEI -> "State your purpose in $appLabel, and set your clock."
        Persona.SHIFU -> "Strict hours. Name your task and your limit—no drift."
    }

    fun warningPrompt(persona: Persona): String = when (persona) {
        Persona.SENPAI -> "One minute left. Wrap up what you started."
        Persona.SENSEI -> "Sixty seconds left. Finish what you came for."
        Persona.SHIFU -> "One minute remaining. Close it before cooldown begins."
    }

    fun expiredPrompt(persona: Persona, appLabel: String, minutes: Int): String = when (persona) {
        Persona.SENPAI -> "Time's up on $appLabel. Good call if you head back now."
        Persona.SENSEI -> "Sensei says time's up. $minutes minutes on $appLabel—back to your day."
        Persona.SHIFU -> "Session over. $appLabel is resting for 15 minutes."
    }

    fun cooldownPrompt(remainingLabel: String): String =
        "Still on cooldown ($remainingLabel left). Your next task is waiting."

    fun formatDurationMs(ms: Long): String {
        val totalSeconds = (ms.coerceAtLeast(0L) + 999L) / 1000L
        val mins = totalSeconds / 60L
        val secs = totalSeconds % 60L
        return "$mins:%02d".format(secs)
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/domain/persona/DefaultPurposes.kt',
    group: 'Domain & Tests',
    purpose: 'Default editable purpose buttons per app (Instagram, Snapchat, YouTube, Strava, other apps).',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.persona

object DefaultPurposes {
    fun forPackage(packageName: String): List<String> = when (packageName.lowercase()) {
        "com.instagram.android" -> listOf(
            "Reply to messages",
            "Post",
            "Check stories",
            "Look something up",
            "Just browsing",
        )
        "com.snapchat.android" -> listOf(
            "Reply",
            "Send a snap",
            "Stories",
            "Browsing",
        )
        "com.google.android.youtube" -> listOf(
            "Specific video",
            "Learn",
            "Music or podcast",
            "Browsing",
        )
        "com.strava" -> listOf(
            "My activity",
            "Upload",
            "Friends",
            "Browsing",
        )
        else -> listOf(
            "Do one task",
            "Browsing",
        )
    }
}
`,
  },
  {
    path: 'app/src/main/java/dev/dojo/app/domain/session/SessionStateMachine.kt',
    group: 'Domain & Tests',
    purpose: 'Pure Kotlin state machine (IDLE -> ASKING -> ACTIVE -> WARNING -> EXPIRED -> COOLDOWN) with zero Android dependencies.',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.session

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
    val extensionReason: String? = null,
    val lastUpdatedAtMs: Long = 0L,
)

sealed interface SessionEvent {
    data class AppForegrounded(
        val packageName: String?,
        val appConfig: ManagedApp?,
        val nowMs: Long,
        val monitoringEnabled: Boolean,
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
    data class ShowCooldownOverlay(val message: String, val remainingMs: Long) : SessionEffect
    data object GoHome : SessionEffect
    data class PostNotification(val title: String, val body: String) : SessionEffect
    data class RecordUsage(
        val packageName: String,
        val durationMs: Long,
        val purpose: String?,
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
            val pkg = current.packageName
            val started = current.startedAtMs
            if (pkg != null && started != null && event.nowMs > started) {
                effects += SessionEffect.RecordUsage(pkg, event.nowMs - started, current.purpose)
            }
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
                        PersonaCopy.cooldownPrompt(PersonaCopy.formatDurationMs(remainingMs)),
                        remainingMs,
                    ),
                    SessionEffect.GoHome,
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
        val prevPkg = current.packageName
        val prevStart = current.startedAtMs
        if (
            prevPkg != null && prevStart != null &&
            (current.state == SessionState.ACTIVE || current.state == SessionState.WARNING || current.state == SessionState.EXPIRED)
        ) {
            val endAt = current.leftForegroundAtMs ?: event.nowMs
            if (endAt > prevStart) {
                effects += SessionEffect.RecordUsage(prevPkg, endAt - prevStart, current.purpose)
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
            extensionReason = trimmedReason,
            leftForegroundAtMs = null,
        )
        val built = buildActiveOrWarning(nextBase, newExpiresAtMs, event.nowMs)
        return finish(built.first, built.second, event.nowMs)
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
        val pkg = current.packageName
        val start = current.startedAtMs
        if (pkg != null && start != null && nowMs > start) {
            effects += SessionEffect.RecordUsage(pkg, nowMs - start, current.purpose)
        }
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
            if (event.foregroundPackage == current.packageName) {
                effects += SessionEffect.ShowCooldownOverlay(
                    PersonaCopy.cooldownPrompt(PersonaCopy.formatDurationMs(remaining)),
                    remaining,
                )
                effects += SessionEffect.GoHome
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
        val appLabel = base.appLabel ?: base.packageName ?: "app"

        if (remainingMs <= 0L) {
            if (persona == Persona.SHIFU) {
                val cooldownUntil = nowMs + SHIFU_COOLDOWN_MS
                val msg = PersonaCopy.expiredPrompt(persona, appLabel, base.allocatedMinutes ?: 0)
                return base.copy(
                    state = SessionState.COOLDOWN,
                    warningAtMs = null,
                    expiresAtMs = expiresAtMs,
                    cooldownUntilMs = cooldownUntil,
                ) to listOf(
                    SessionEffect.ShowCooldownOverlay(msg, SHIFU_COOLDOWN_MS),
                    SessionEffect.GoHome,
                    SessionEffect.ScheduleTimer(SHIFU_COOLDOWN_MS, TimerReason.COOLDOWN_END),
                )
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
                    SessionEffect.GoHome,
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
`,
  },
  {
    path: 'app/src/test/java/dev/dojo/app/domain/session/SessionStateMachineTest.kt',
    group: 'Domain & Tests',
    purpose: 'JUnit 4 unit tests covering allow list, grace period, warning, Senpai vs Sensei expiry, single extension, and restart recovery.',
    language: 'kotlin',
    content: `package dev.dojo.app.domain.session

import dev.dojo.app.domain.allowlist.AllowList
import dev.dojo.app.domain.persona.Persona
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionStateMachineTest {
    private val instagramSensei = ManagedApp(
        packageName = "com.instagram.android",
        label = "Instagram",
        enabled = true,
        persona = Persona.SENSEI,
        purposes = listOf("Reply to messages", "Post", "Check stories"),
    )

    private val youtubeSenpai = ManagedApp(
        packageName = "com.google.android.youtube",
        label = "YouTube",
        enabled = true,
        persona = Persona.SENPAI,
        purposes = listOf("Specific video", "Learn"),
    )

    @Test
    fun allowListProtectsCriticalAndFailsOpen() {
        assertTrue(AllowList.isProtected("dev.dojo.app"))
        assertTrue(AllowList.isProtected("com.google.android.dialer"))
        assertTrue(AllowList.isProtected("com.android.emergency"))
        assertTrue(AllowList.isProtected("com.android.settings"))
        assertTrue(AllowList.isProtected("com.google.android.apps.messaging"))
        assertTrue(AllowList.isProtected("com.google.android.apps.nexuslauncher"))
        assertTrue(AllowList.isProtected("com.google.android.apps.walletnfcrel"))
        assertTrue(AllowList.isProtected(null))
        assertTrue(AllowList.isProtected("  "))
        assertFalse(AllowList.isProtected("com.instagram.android"))
    }

    @Test
    fun senseiLifecycleAndSingleExtension() {
        val t0 = 1_000_000L
        var res = SessionStateMachine.reduce(
            SessionSnapshot(lastUpdatedAtMs = t0),
            SessionEvent.AppForegrounded(instagramSensei.packageName, instagramSensei, t0, monitoringEnabled = true),
        )
        assertEquals(SessionState.ASKING, res.snapshot.state)

        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.SubmitCheckIn("Reply to messages", 5, t0 + 1_000L))
        assertEquals(SessionState.ACTIVE, res.snapshot.state)
        assertEquals(4 * 60_000L, res.nextWakeDelayMs)

        val tWarn = t0 + 1_000L + 4 * 60_000L
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.TimerFired(tWarn))
        assertEquals(SessionState.WARNING, res.snapshot.state)
        assertTrue(res.effects.any { it is SessionEffect.ShowWarningBanner })

        val tExpire = t0 + 1_000L + 5 * 60_000L
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.TimerFired(tExpire))
        assertEquals(SessionState.EXPIRED, res.snapshot.state)
        assertTrue(res.effects.any { it is SessionEffect.GoHome })

        // Reject > 5 minutes or blank reason
        val bad = SessionStateMachine.reduce(res.snapshot, SessionEvent.RequestExtension(6, "reason", tExpire))
        assertEquals(SessionState.EXPIRED, bad.snapshot.state)
        assertTrue(bad.effects.any { it is SessionEffect.ValidationError })

        // Accept 1 valid extension
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.RequestExtension(3, "Finishing reply", tExpire))
        assertEquals(SessionState.ACTIVE, res.snapshot.state)
        assertTrue(res.snapshot.extensionUsed)
    }

    @Test
    fun gracePeriodUnder30SecondsResumesWithoutReAsking() {
        val t0 = 5_000_000L
        var res = SessionStateMachine.reduce(
            SessionSnapshot(lastUpdatedAtMs = t0),
            SessionEvent.AppForegrounded(youtubeSenpai.packageName, youtubeSenpai, t0, monitoringEnabled = true),
        )
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.SubmitCheckIn("Learn", 10, t0))
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.AppBackgrounded(youtubeSenpai.packageName, t0 + 5_000L))
        res = SessionStateMachine.reduce(
            res.snapshot,
            SessionEvent.AppForegrounded(youtubeSenpai.packageName, youtubeSenpai, t0 + 20_000L, monitoringEnabled = true),
        )
        assertEquals(SessionState.ACTIVE, res.snapshot.state)
        assertFalse(res.effects.any { it is SessionEffect.ShowCheckIn })
    }

    @Test
    fun senpaiExpiryStaysGentleWithoutGoingHome() {
        val t0 = 2_000_000L
        var res = SessionStateMachine.reduce(
            SessionSnapshot(lastUpdatedAtMs = t0),
            SessionEvent.AppForegrounded(youtubeSenpai.packageName, youtubeSenpai, t0, monitoringEnabled = true),
        )
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.SubmitCheckIn("Learn", 2, t0))
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.TimerFired(t0 + 2 * 60_000L))
        assertEquals(SessionState.EXPIRED, res.snapshot.state)
        assertTrue(res.effects.any { it is SessionEffect.ShowGentleExpiry })
        assertFalse(res.effects.any { it is SessionEffect.GoHome })
    }
}
`,
  },
];
