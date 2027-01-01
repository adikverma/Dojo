package dev.dojo.app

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
