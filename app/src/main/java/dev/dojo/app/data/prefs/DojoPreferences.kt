package dev.dojo.app.data.prefs

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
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
        val MORNING_HOUR = intPreferencesKey("morning_hour")
        val MORNING_MINUTE = intPreferencesKey("morning_minute")
        val EVENING_HOUR = intPreferencesKey("evening_hour")
        val EVENING_MINUTE = intPreferencesKey("evening_minute")
        // Phase 4
        val INSPECTOR_ENABLED = booleanPreferencesKey("inspector_enabled")
        val INSPECTOR_TARGET_PACKAGE = stringPreferencesKey("inspector_target_package")
        val A11Y_PAUSED_FOR_PAYMENTS = booleanPreferencesKey("a11y_paused_for_payments")
    }

    val monitoringEnabled: Flow<Boolean> =
        context.dataStore.data.map { it[Keys.MONITORING_ENABLED] ?: true }

    val onboardingComplete: Flow<Boolean> =
        context.dataStore.data.map { it[Keys.ONBOARDING_COMPLETE] ?: false }

    val lastHeartbeatMs: Flow<Long> =
        context.dataStore.data.map { it[Keys.LAST_HEARTBEAT_MS] ?: 0L }

    val morningHour: Flow<Int> =
        context.dataStore.data.map { it[Keys.MORNING_HOUR] ?: 8 }

    val morningMinute: Flow<Int> =
        context.dataStore.data.map { it[Keys.MORNING_MINUTE] ?: 0 }

    val eveningHour: Flow<Int> =
        context.dataStore.data.map { it[Keys.EVENING_HOUR] ?: 21 }

    val eveningMinute: Flow<Int> =
        context.dataStore.data.map { it[Keys.EVENING_MINUTE] ?: 0 }

    val inspectorEnabled: Flow<Boolean> =
        context.dataStore.data.map { it[Keys.INSPECTOR_ENABLED] ?: false }

    val inspectorTargetPackage: Flow<String> =
        context.dataStore.data.map { it[Keys.INSPECTOR_TARGET_PACKAGE] ?: "" }

    val accessibilityPausedForPayments: Flow<Boolean> =
        context.dataStore.data.map { it[Keys.A11Y_PAUSED_FOR_PAYMENTS] ?: false }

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

    suspend fun setMorningTime(hour: Int, minute: Int) {
        context.dataStore.edit {
            it[Keys.MORNING_HOUR] = hour.coerceIn(0, 23)
            it[Keys.MORNING_MINUTE] = minute.coerceIn(0, 59)
        }
    }

    suspend fun setEveningTime(hour: Int, minute: Int) {
        context.dataStore.edit {
            it[Keys.EVENING_HOUR] = hour.coerceIn(0, 23)
            it[Keys.EVENING_MINUTE] = minute.coerceIn(0, 59)
        }
    }

    suspend fun setInspectorEnabled(enabled: Boolean) {
        context.dataStore.edit { it[Keys.INSPECTOR_ENABLED] = enabled }
    }

    suspend fun setInspectorTargetPackage(packageName: String) {
        context.dataStore.edit { it[Keys.INSPECTOR_TARGET_PACKAGE] = packageName.trim() }
    }

    suspend fun setAccessibilityPausedForPayments(paused: Boolean) {
        context.dataStore.edit { it[Keys.A11Y_PAUSED_FOR_PAYMENTS] = paused }
    }
}
