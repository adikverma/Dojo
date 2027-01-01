package dev.dojo.app.domain.persona

enum class Persona(val displayName: String, val tierLabel: String) {
    SENPAI("Senpai", "Gentle"),
    SENSEI("Sensei", "Firm"),
    SHIFU("Shifu", "Strict"),
}

object PersonaCopy {
    const val SHIFU_COMMITMENT_SENTENCE =
        "I am choosing to bypass Shifu for a genuine urgent need."
    const val EMERGENCY_UNLOCK_MAX_PER_DAY = 2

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

    fun budgetExceededPrompt(appLabel: String, budgetMinutes: Int): String =
        "Daily budget ($budgetMinutes min) reached for $appLabel. Resting for 15 minutes."

    fun cooldownPrompt(remainingLabel: String): String =
        "Still on cooldown ($remainingLabel left). Your next task is waiting."

    fun formatDurationMs(ms: Long): String {
        val totalSeconds = (ms.coerceAtLeast(0L) + 999L) / 1000L
        val mins = totalSeconds / 60L
        val secs = totalSeconds % 60L
        return "$mins:%02d".format(secs)
    }
}
