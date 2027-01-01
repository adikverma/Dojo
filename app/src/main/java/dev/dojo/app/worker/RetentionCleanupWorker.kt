package dev.dojo.app.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dev.dojo.app.DojoApplication
import java.time.LocalDate

class RetentionCleanupWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val app = applicationContext as? DojoApplication ?: return Result.success()
        val ninetyDaysMs = 90L * 24L * 60L * 60L * 1000L
        val cutoffMs = System.currentTimeMillis() - ninetyDaysMs
        val cutoffDateKey = LocalDate.now().minusDays(90).toString()
        runCatching {
            val dao = app.database.dao()
            dao.deleteHistoryOlderThan(cutoffMs)
            dao.deleteScreenTimeOlderThan(cutoffDateKey)
            dao.deleteEmergencyUnlocksOlderThan(cutoffMs)
            dao.deleteInspectedViewIdsOlderThan(cutoffMs)
        }
        return Result.success()
    }
}
