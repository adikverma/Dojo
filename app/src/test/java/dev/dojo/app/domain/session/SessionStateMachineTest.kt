package dev.dojo.app.domain.session

import dev.dojo.app.domain.allowlist.AllowList
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.persona.PersonaCopy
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

    private val snapShifu = ManagedApp(
        packageName = "com.snapchat.android",
        label = "Snapchat",
        enabled = true,
        persona = Persona.SHIFU,
        purposes = listOf("Reply", "Send a snap"),
        dailyBudgetMinutes = 20,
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
        assertTrue(res.effects.any { it is SessionEffect.ShowFirmExpiryOverlay })

        // Reject > 5 minutes
        val bad = SessionStateMachine.reduce(res.snapshot, SessionEvent.RequestExtension(6, "reason", tExpire))
        assertEquals(SessionState.EXPIRED, bad.snapshot.state)
        assertTrue(bad.effects.any { it is SessionEffect.ValidationError })

        // Accept 1 valid extension
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.RequestExtension(3, "Finishing reply", tExpire))
        assertEquals(SessionState.ACTIVE, res.snapshot.state)
        assertTrue(res.snapshot.extensionUsed)
        assertEquals(3, res.snapshot.extensionMinutes)

        // Second extension rejected after second expiry
        res = SessionStateMachine.reduce(res.snapshot, SessionEvent.TimerFired(tExpire + 3 * 60_000L))
        val second = SessionStateMachine.reduce(res.snapshot, SessionEvent.RequestExtension(2, "More time", tExpire + 3 * 60_000L))
        assertEquals(SessionState.EXPIRED, second.snapshot.state)
        assertTrue(second.effects.any { it is SessionEffect.ValidationError })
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

    @Test
    fun shifuBudgetAndEmergencyUnlockLimit() {
        val t0 = 8_000_000L
        var res = SessionStateMachine.reduce(
            SessionSnapshot(lastUpdatedAtMs = t0),
            SessionEvent.AppForegrounded(
                snapShifu.packageName,
                snapShifu,
                t0,
                monitoringEnabled = true,
                usedTodayMinutes = 25,
            ),
        )
        assertEquals(SessionState.COOLDOWN, res.snapshot.state)
        assertTrue(res.effects.any { it is SessionEffect.ShowCooldownOverlay })

        // Blocked if daily limit already hit
        val denied = SessionStateMachine.reduce(
            res.snapshot,
            SessionEvent.EmergencyUnlock(PersonaCopy.SHIFU_COMMITMENT_SENTENCE, unlocksUsedToday = 2, nowMs = t0 + 10_000L),
        )
        assertEquals(SessionState.COOLDOWN, denied.snapshot.state)
        assertTrue(denied.effects.any { it is SessionEffect.ValidationError })

        // Allowed if under limit and sentence matches
        res = SessionStateMachine.reduce(
            res.snapshot,
            SessionEvent.EmergencyUnlock(PersonaCopy.SHIFU_COMMITMENT_SENTENCE, unlocksUsedToday = 1, nowMs = t0 + 10_000L),
        )
        assertEquals(SessionState.IDLE, res.snapshot.state)
        assertTrue(res.effects.any { it is SessionEffect.RecordEmergencyUnlock })
    }

    @Test
    fun cooldownPersistsAcrossRestart() {
        val t0 = 9_000_000L
        val cooldownSnapshot = SessionSnapshot(
            state = SessionState.COOLDOWN,
            packageName = snapShifu.packageName,
            appLabel = snapShifu.label,
            persona = Persona.SHIFU,
            cooldownUntilMs = t0 + SessionStateMachine.SHIFU_COOLDOWN_MS,
            lastUpdatedAtMs = t0,
        )
        val res = SessionStateMachine.reduce(
            cooldownSnapshot,
            SessionEvent.ResumeAfterRestart(snapShifu.packageName, t0 + 60_000L),
        )
        assertEquals(SessionState.COOLDOWN, res.snapshot.state)
        assertTrue(res.effects.any { it is SessionEffect.ShowCooldownOverlay })
        assertTrue(res.effects.any { it is SessionEffect.ScheduleTimer })
    }
}
