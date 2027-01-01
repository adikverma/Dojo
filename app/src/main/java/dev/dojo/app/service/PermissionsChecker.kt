package dev.dojo.app.service

import android.Manifest
import android.app.AlarmManager
import android.app.AppOpsManager
import android.content.ComponentName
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
    val calendarRead: Boolean,
    val exactAlarms: Boolean,
    val accessibilityEnabled: Boolean,
) {
    val phase1CoreGranted: Boolean
        get() = usageAccess && overlay && notifications
}

object PermissionsChecker {
    fun check(context: Context): PermissionsHealth {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName,
        )
        val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val alarm = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return PermissionsHealth(
            usageAccess = mode == AppOpsManager.MODE_ALLOWED,
            overlay = Settings.canDrawOverlays(context),
            notifications = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED,
            batteryUnrestricted = power.isIgnoringBatteryOptimizations(context.packageName),
            calendarRead = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.READ_CALENDAR,
            ) == PackageManager.PERMISSION_GRANTED,
            exactAlarms = alarm.canScheduleExactAlarms(),
            accessibilityEnabled = isAccessibilityServiceEnabled(context),
        )
    }

    fun isAccessibilityServiceEnabled(context: Context): Boolean {
        if (AccessibilityBridge.isConnected.value) return true
        val expected = ComponentName(context, DojoAccessibilityService::class.java).flattenToString()
        val enabledServices = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
        ) ?: return false
        return enabledServices.split(':').any { it.equals(expected, ignoreCase = true) }
    }

    fun isHeartbeatStale(
        lastHeartbeatMs: Long,
        isScreenOn: Boolean,
        accessibilityConnected: Boolean = false,
        nowMs: Long = System.currentTimeMillis(),
    ): Boolean {
        // When Accessibility is connected, idle polling intentionally stops between sessions.
        if (!isScreenOn || accessibilityConnected) return false
        if (lastHeartbeatMs <= 0L) return true
        return (nowMs - lastHeartbeatMs) > 30_000L
    }

    fun usageAccessIntent(): Intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)

    fun overlayIntent(context: Context): Intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:${context.packageName}"),
    )

    fun notificationIntent(context: Context): Intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    }

    fun batteryOptimizationIntent(context: Context): Intent = Intent(
        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
        Uri.parse("package:${context.packageName}"),
    )

    fun exactAlarmIntent(context: Context): Intent = Intent(
        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
        Uri.parse("package:${context.packageName}"),
    )

    fun accessibilitySettingsIntent(): Intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)

    fun appDetailsIntent(context: Context): Intent = Intent(
        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
        Uri.parse("package:${context.packageName}"),
    )
}
