package dev.dojo.app.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey
import dev.dojo.app.domain.persona.DefaultPurposes
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.planner.FocusRule
import dev.dojo.app.domain.planner.PlanTask
import dev.dojo.app.domain.planner.TaskPriority
import dev.dojo.app.domain.screen.ScreenRule
import dev.dojo.app.domain.session.ManagedApp
import dev.dojo.app.domain.session.SessionSnapshot
import dev.dojo.app.domain.session.SessionState

@Entity(tableName = "managed_apps")
data class ManagedAppEntity(
    @PrimaryKey val packageName: String,
    val label: String,
    val enabled: Boolean,
    val personaName: String,
    val purposesDelimited: String, // newline-separated editable list
    val dailyBudgetMinutes: Int? = null,
) {
    fun toDomain(): ManagedApp = ManagedApp(
        packageName = packageName,
        label = label,
        enabled = enabled,
        persona = runCatching { Persona.valueOf(personaName) }.getOrDefault(Persona.SENSEI),
        purposes = purposesDelimited.lines().map { it.trim() }.filter { it.isNotEmpty() }
            .ifEmpty { DefaultPurposes.forPackage(packageName) },
        dailyBudgetMinutes = dailyBudgetMinutes,
    )
}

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
    val extensionMinutes: Int = 0,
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
        extensionMinutes = extensionMinutes,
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
            extensionMinutes = s.extensionMinutes,
            extensionReason = s.extensionReason,
            lastUpdatedAtMs = s.lastUpdatedAtMs,
        )
    }
}

@Entity(tableName = "daily_screen_time", primaryKeys = ["dateKey", "packageName"])
data class DailyScreenTimeEntity(
    val dateKey: String,
    val packageName: String,
    val durationMs: Long,
    val sessionsCount: Int,
)

@Entity(tableName = "session_history_v2")
data class SessionHistoryV2Entity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateKey: String,
    val packageName: String,
    val appLabel: String,
    val personaName: String,
    val purpose: String,
    val plannedMinutes: Int,
    val actualMinutes: Int,
    val outcome: String, // KEPT | OVERRUN
    val extensionMinutes: Int,
    val extensionReason: String?,
    val startedAtMs: Long,
    val endedAtMs: Long,
)

@Entity(tableName = "emergency_unlocks")
data class EmergencyUnlockEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val dateKey: String,
    val packageName: String,
    val appLabel: String,
    val sentence: String,
    val unlockedAtMs: Long,
)

@Entity(tableName = "tasks")
data class TaskEntity(
    @PrimaryKey val id: String,
    val title: String,
    val notes: String,
    val deadlineMs: Long,
    val priority: String, // HIGH | MEDIUM | LOW
    val estimateMinutes: Int,
    val repeatRule: String, // NONE | DAILY | WEEKDAYS | WEEKLY
    val reminderLeadMinutes: Int,
    val completed: Boolean,
) {
    fun toDomain(): PlanTask = PlanTask(
        id = id,
        title = title,
        deadlineMs = deadlineMs,
        priority = runCatching { TaskPriority.valueOf(priority) }.getOrDefault(TaskPriority.MEDIUM),
        estimateMinutes = estimateMinutes,
        reminderLeadMinutes = reminderLeadMinutes,
        completed = completed,
    )
}

@Entity(tableName = "focus_blocks")
data class FocusBlockEntity(
    @PrimaryKey val id: String,
    val label: String,
    val kind: String, // STUDY | WORK | SLEEP
    val enabled: Boolean,
    val daysOfWeekCsv: String, // e.g. "1,2,3,4,5" (0=Sun..6=Sat)
    val startHour: Int,
    val startMinute: Int,
    val endHour: Int,
    val endMinute: Int,
    val calendarTitleMatch: String?,
    val escalatedPackagesDelimited: String, // newline-separated
) {
    fun toDomain(): FocusRule = FocusRule(
        id = id,
        label = label,
        enabled = enabled,
        daysOfWeek = daysOfWeekCsv.split(",").mapNotNull { it.trim().toIntOrNull() }.toSet(),
        startMinOfDay = startHour * 60 + startMinute,
        endMinOfDay = endHour * 60 + endMinute,
        calendarTitleMatch = calendarTitleMatch?.takeIf { it.isNotBlank() },
        escalatedPackages = escalatedPackagesDelimited.lines().map { it.trim() }.filter { it.isNotEmpty() }.toSet(),
    )
}

@Entity(tableName = "screen_rules")
data class ScreenRuleEntity(
    @PrimaryKey val id: String,
    val packageName: String,
    val screenLabel: String, // e.g. Chat, Reels, Stories, Feed, Shorts
    val viewIdResourceName: String,
    val requireSelected: Boolean,
    val enabled: Boolean,
    val updatedAtMs: Long,
) {
    fun toDomain(): ScreenRule = ScreenRule(
        id = id,
        packageName = packageName,
        screenLabel = screenLabel,
        viewIdResourceName = viewIdResourceName,
        requireSelected = requireSelected,
        enabled = enabled,
    )
}

@Entity(tableName = "inspected_view_ids", primaryKeys = ["packageName", "viewIdResourceName"])
data class InspectedViewIdEntity(
    val packageName: String,
    val viewIdResourceName: String,
    val isSelectedTab: Boolean,
    val seenCount: Int,
    val lastSeenAtMs: Long,
)
