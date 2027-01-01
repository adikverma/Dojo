package dev.dojo.app.data.db

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

@Dao
interface DojoDao {
    // Managed Apps
    @Query("SELECT * FROM managed_apps ORDER BY label ASC")
    fun observeManagedApps(): Flow<List<ManagedAppEntity>>

    @Query("SELECT * FROM managed_apps ORDER BY label ASC")
    suspend fun getAllManagedApps(): List<ManagedAppEntity>

    @Query("SELECT * FROM managed_apps WHERE packageName = :pkg LIMIT 1")
    suspend fun getManagedApp(pkg: String): ManagedAppEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertManagedApp(app: ManagedAppEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertManagedApps(apps: List<ManagedAppEntity>)

    // Active Session
    @Query("SELECT * FROM active_session WHERE id = 1 LIMIT 1")
    suspend fun getActiveSession(): ActiveSessionEntity?

    @Query("SELECT * FROM active_session WHERE id = 1 LIMIT 1")
    fun observeActiveSession(): Flow<ActiveSessionEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveActiveSession(session: ActiveSessionEntity)

    // Daily Screen Time (Phase 2)
    @Query("SELECT * FROM daily_screen_time ORDER BY dateKey DESC, durationMs DESC")
    fun observeDailyScreenTime(): Flow<List<DailyScreenTimeEntity>>

    @Query("SELECT * FROM daily_screen_time WHERE dateKey >= :sinceDateKey ORDER BY dateKey DESC, durationMs DESC")
    suspend fun getDailyScreenTimeSince(sinceDateKey: String): List<DailyScreenTimeEntity>

    @Query("SELECT * FROM daily_screen_time ORDER BY dateKey DESC, durationMs DESC")
    suspend fun getAllDailyScreenTime(): List<DailyScreenTimeEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDailyScreenTime(rows: List<DailyScreenTimeEntity>)

    @Query("DELETE FROM daily_screen_time WHERE dateKey < :cutoffDateKey")
    suspend fun deleteScreenTimeOlderThan(cutoffDateKey: String): Int

    // Session History v2 (Phase 2)
    @Query("SELECT * FROM session_history_v2 ORDER BY startedAtMs DESC")
    fun observeSessionHistory(): Flow<List<SessionHistoryV2Entity>>

    @Query("SELECT * FROM session_history_v2 ORDER BY startedAtMs DESC")
    suspend fun getAllSessionHistory(): List<SessionHistoryV2Entity>

    @Insert
    suspend fun insertSessionHistory(entry: SessionHistoryV2Entity)

    @Query("DELETE FROM session_history_v2 WHERE endedAtMs < :cutoffMs")
    suspend fun deleteHistoryOlderThan(cutoffMs: Long): Int

    // Shifu Emergency Unlocks (Phase 2)
    @Query("SELECT * FROM emergency_unlocks ORDER BY unlockedAtMs DESC")
    fun observeEmergencyUnlocks(): Flow<List<EmergencyUnlockEntity>>

    @Query("SELECT * FROM emergency_unlocks ORDER BY unlockedAtMs DESC")
    suspend fun getAllEmergencyUnlocks(): List<EmergencyUnlockEntity>

    @Query("SELECT COUNT(*) FROM emergency_unlocks WHERE dateKey = :dateKey")
    suspend fun countEmergencyUnlocksForDate(dateKey: String): Int

    @Insert
    suspend fun insertEmergencyUnlock(entry: EmergencyUnlockEntity)

    @Query("DELETE FROM emergency_unlocks WHERE unlockedAtMs < :cutoffMs")
    suspend fun deleteEmergencyUnlocksOlderThan(cutoffMs: Long): Int

    // Tasks (Phase 3)
    @Query("SELECT * FROM tasks ORDER BY completed ASC, deadlineMs ASC")
    fun observeTasks(): Flow<List<TaskEntity>>

    @Query("SELECT * FROM tasks ORDER BY completed ASC, deadlineMs ASC")
    suspend fun getAllTasks(): List<TaskEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTask(task: TaskEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTasks(tasks: List<TaskEntity>)

    @Query("DELETE FROM tasks WHERE id = :id")
    suspend fun deleteTask(id: String)

    // Focus Blocks (Phase 3)
    @Query("SELECT * FROM focus_blocks ORDER BY startHour ASC, startMinute ASC")
    fun observeFocusBlocks(): Flow<List<FocusBlockEntity>>

    @Query("SELECT * FROM focus_blocks ORDER BY startHour ASC, startMinute ASC")
    suspend fun getAllFocusBlocks(): List<FocusBlockEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFocusBlock(block: FocusBlockEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFocusBlocks(blocks: List<FocusBlockEntity>)

    @Query("DELETE FROM focus_blocks WHERE id = :id")
    suspend fun deleteFocusBlock(id: String)

    // Screen Rules (Phase 4 — editable in Room, never hard-coded)
    @Query("SELECT * FROM screen_rules ORDER BY packageName ASC, screenLabel ASC")
    fun observeScreenRules(): Flow<List<ScreenRuleEntity>>

    @Query("SELECT * FROM screen_rules ORDER BY packageName ASC, screenLabel ASC")
    suspend fun getAllScreenRules(): List<ScreenRuleEntity>

    @Query("SELECT * FROM screen_rules WHERE packageName = :pkg AND enabled = 1")
    suspend fun getEnabledScreenRulesForPackage(pkg: String): List<ScreenRuleEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertScreenRule(rule: ScreenRuleEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertScreenRules(rules: List<ScreenRuleEntity>)

    @Query("DELETE FROM screen_rules WHERE id = :id")
    suspend fun deleteScreenRule(id: String)

    // Screen Inspector Captured View IDs (Phase 4 — IDs + selected flag only, never text)
    @Query("SELECT * FROM inspected_view_ids ORDER BY lastSeenAtMs DESC, seenCount DESC")
    fun observeInspectedViewIds(): Flow<List<InspectedViewIdEntity>>

    @Query("SELECT * FROM inspected_view_ids WHERE packageName = :pkg AND viewIdResourceName = :viewId LIMIT 1")
    suspend fun getInspectedViewId(pkg: String, viewId: String): InspectedViewIdEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertInspectedViewId(entry: InspectedViewIdEntity)

    @Query("DELETE FROM inspected_view_ids")
    suspend fun clearInspectedViewIds()

    @Query("DELETE FROM inspected_view_ids WHERE lastSeenAtMs < :cutoffMs")
    suspend fun deleteInspectedViewIdsOlderThan(cutoffMs: Long): Int

    // Manual Reset / Clear Data
    @Query("DELETE FROM session_history_v2")
    suspend fun clearSessionHistory()

    @Query("DELETE FROM daily_screen_time")
    suspend fun clearDailyScreenTime()

    @Query("DELETE FROM emergency_unlocks")
    suspend fun clearEmergencyUnlocks()
}

@Database(
    entities = [
        ManagedAppEntity::class,
        ActiveSessionEntity::class,
        DailyScreenTimeEntity::class,
        SessionHistoryV2Entity::class,
        EmergencyUnlockEntity::class,
        TaskEntity::class,
        FocusBlockEntity::class,
        ScreenRuleEntity::class,
        InspectedViewIdEntity::class,
    ],
    version = 2,
    exportSchema = false,
)
abstract class DojoDatabase : RoomDatabase() {
    abstract fun dao(): DojoDao

    companion object {
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `screen_rules` (
                        `id` TEXT NOT NULL,
                        `packageName` TEXT NOT NULL,
                        `screenLabel` TEXT NOT NULL,
                        `viewIdResourceName` TEXT NOT NULL,
                        `requireSelected` INTEGER NOT NULL,
                        `enabled` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `inspected_view_ids` (
                        `packageName` TEXT NOT NULL,
                        `viewIdResourceName` TEXT NOT NULL,
                        `isSelectedTab` INTEGER NOT NULL,
                        `seenCount` INTEGER NOT NULL,
                        `lastSeenAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`packageName`, `viewIdResourceName`)
                    )
                    """.trimIndent()
                )
            }
        }

        fun build(context: Context): DojoDatabase = Room.databaseBuilder(
            context.applicationContext,
            DojoDatabase::class.java,
            "dojo_private.db",
        )
            .addMigrations(MIGRATION_1_2)
            .build()
    }
}
