package dev.dojo.app.data.export

import android.content.Context
import android.net.Uri
import dev.dojo.app.data.db.DailyScreenTimeEntity
import dev.dojo.app.data.db.DojoDao
import dev.dojo.app.data.db.EmergencyUnlockEntity
import dev.dojo.app.data.db.FocusBlockEntity
import dev.dojo.app.data.db.ManagedAppEntity
import dev.dojo.app.data.db.ScreenRuleEntity
import dev.dojo.app.data.db.SessionHistoryV2Entity
import dev.dojo.app.data.db.TaskEntity
import org.json.JSONArray
import org.json.JSONObject

/**
 * Offline JSON backup/restore via Storage Access Framework.
 * Zero storage permissions required.
 */
object DataExportManager {
    const val SCHEMA_VERSION = 4

    suspend fun buildExportPayload(dao: DojoDao): JSONObject {
        val apps = dao.getAllManagedApps()
        val daily = dao.getAllDailyScreenTime()
        val sessions = dao.getAllSessionHistory()
        val unlocks = dao.getAllEmergencyUnlocks()
        val tasks = dao.getAllTasks()
        val blocks = dao.getAllFocusBlocks()
        val screenRules = dao.getAllScreenRules()

        return JSONObject().apply {
            put("schemaVersion", SCHEMA_VERSION)
            put("exportedAtMs", System.currentTimeMillis())
            put("managedApps", JSONArray().apply {
                apps.forEach { a ->
                    put(JSONObject().apply {
                        put("packageName", a.packageName)
                        put("label", a.label)
                        put("enabled", a.enabled)
                        put("personaName", a.personaName)
                        put("purposesDelimited", a.purposesDelimited)
                        if (a.dailyBudgetMinutes != null) put("dailyBudgetMinutes", a.dailyBudgetMinutes)
                    })
                }
            })
            put("dailyScreenTime", JSONArray().apply {
                daily.forEach { d ->
                    put(JSONObject().apply {
                        put("dateKey", d.dateKey)
                        put("packageName", d.packageName)
                        put("durationMs", d.durationMs)
                        put("sessionsCount", d.sessionsCount)
                    })
                }
            })
            put("sessionHistory", JSONArray().apply {
                sessions.forEach { s ->
                    put(JSONObject().apply {
                        put("dateKey", s.dateKey)
                        put("packageName", s.packageName)
                        put("appLabel", s.appLabel)
                        put("personaName", s.personaName)
                        put("purpose", s.purpose)
                        put("plannedMinutes", s.plannedMinutes)
                        put("actualMinutes", s.actualMinutes)
                        put("outcome", s.outcome)
                        put("extensionMinutes", s.extensionMinutes)
                        put("extensionReason", s.extensionReason ?: "")
                        put("startedAtMs", s.startedAtMs)
                        put("endedAtMs", s.endedAtMs)
                    })
                }
            })
            put("emergencyUnlocks", JSONArray().apply {
                unlocks.forEach { u ->
                    put(JSONObject().apply {
                        put("dateKey", u.dateKey)
                        put("packageName", u.packageName)
                        put("appLabel", u.appLabel)
                        put("sentence", u.sentence)
                        put("unlockedAtMs", u.unlockedAtMs)
                    })
                }
            })
            put("tasks", JSONArray().apply {
                tasks.forEach { t ->
                    put(JSONObject().apply {
                        put("id", t.id)
                        put("title", t.title)
                        put("notes", t.notes)
                        put("deadlineMs", t.deadlineMs)
                        put("priority", t.priority)
                        put("estimateMinutes", t.estimateMinutes)
                        put("repeatRule", t.repeatRule)
                        put("reminderLeadMinutes", t.reminderLeadMinutes)
                        put("completed", t.completed)
                    })
                }
            })
            put("focusBlocks", JSONArray().apply {
                blocks.forEach { b ->
                    put(JSONObject().apply {
                        put("id", b.id)
                        put("label", b.label)
                        put("kind", b.kind)
                        put("enabled", b.enabled)
                        put("daysOfWeekCsv", b.daysOfWeekCsv)
                        put("startHour", b.startHour)
                        put("startMinute", b.startMinute)
                        put("endHour", b.endHour)
                        put("endMinute", b.endMinute)
                        put("calendarTitleMatch", b.calendarTitleMatch ?: "")
                        put("escalatedPackagesDelimited", b.escalatedPackagesDelimited)
                    })
                }
            })
            put("screenRules", JSONArray().apply {
                screenRules.forEach { r ->
                    put(JSONObject().apply {
                        put("id", r.id)
                        put("packageName", r.packageName)
                        put("screenLabel", r.screenLabel)
                        put("viewIdResourceName", r.viewIdResourceName)
                        put("requireSelected", r.requireSelected)
                        put("enabled", r.enabled)
                        put("updatedAtMs", r.updatedAtMs)
                    })
                }
            })
        }
    }

    fun writeJsonToUri(context: Context, uri: Uri, payload: JSONObject): Result<Unit> = runCatching {
        context.contentResolver.openOutputStream(uri)?.use { stream ->
            stream.write(payload.toString(2).toByteArray(Charsets.UTF_8))
        } ?: error("Could not open destination file.")
    }

    fun readAndValidateJsonFromUri(context: Context, uri: Uri): Result<JSONObject> = runCatching {
        val raw = context.contentResolver.openInputStream(uri)?.use { stream ->
            stream.bufferedReader(Charsets.UTF_8).readText()
        } ?: error("Could not read selected file.")

        val obj = JSONObject(raw)
        val version = obj.optInt("schemaVersion", -1)
        require(version in 2..SCHEMA_VERSION) {
            "Unsupported backup schema version ($version)."
        }
        require(obj.has("managedApps") && obj.get("managedApps") is JSONArray) {
            "Backup file is missing managedApps."
        }
        require(obj.has("dailyScreenTime") && obj.get("dailyScreenTime") is JSONArray) {
            "Backup file is missing dailyScreenTime."
        }
        obj
    }

    suspend fun importPayload(dao: DojoDao, obj: JSONObject): Result<String> = runCatching {
        val appsArr = obj.getJSONArray("managedApps")
        val apps = buildList {
            for (i in 0 until appsArr.length()) {
                val a = appsArr.getJSONObject(i)
                add(
                    ManagedAppEntity(
                        packageName = a.getString("packageName"),
                        label = a.optString("label", a.getString("packageName")),
                        enabled = a.optBoolean("enabled", false),
                        personaName = a.optString("personaName", "SENSEI"),
                        purposesDelimited = a.optString("purposesDelimited", ""),
                        dailyBudgetMinutes = if (a.has("dailyBudgetMinutes")) a.optInt("dailyBudgetMinutes") else null,
                    )
                )
            }
        }
        dao.upsertManagedApps(apps)

        val dailyArr = obj.getJSONArray("dailyScreenTime")
        val daily = buildList {
            for (i in 0 until dailyArr.length()) {
                val d = dailyArr.getJSONObject(i)
                add(
                    DailyScreenTimeEntity(
                        dateKey = d.getString("dateKey"),
                        packageName = d.getString("packageName"),
                        durationMs = d.optLong("durationMs", 0L),
                        sessionsCount = d.optInt("sessionsCount", 0),
                    )
                )
            }
        }
        dao.upsertDailyScreenTime(daily)

        var importedTasks = 0
        obj.optJSONArray("tasks")?.let { arr ->
            val list = buildList {
                for (i in 0 until arr.length()) {
                    val t = arr.getJSONObject(i)
                    add(
                        TaskEntity(
                            id = t.getString("id"),
                            title = t.getString("title"),
                            notes = t.optString("notes", ""),
                            deadlineMs = t.getLong("deadlineMs"),
                            priority = t.optString("priority", "MEDIUM"),
                            estimateMinutes = t.optInt("estimateMinutes", 20),
                            repeatRule = t.optString("repeatRule", "NONE"),
                            reminderLeadMinutes = t.optInt("reminderLeadMinutes", 15),
                            completed = t.optBoolean("completed", false),
                        )
                    )
                }
            }
            dao.upsertTasks(list)
            importedTasks = list.size
        }

        obj.optJSONArray("focusBlocks")?.let { arr ->
            val list = buildList {
                for (i in 0 until arr.length()) {
                    val b = arr.getJSONObject(i)
                    add(
                        FocusBlockEntity(
                            id = b.getString("id"),
                            label = b.getString("label"),
                            kind = b.optString("kind", "STUDY"),
                            enabled = b.optBoolean("enabled", true),
                            daysOfWeekCsv = b.optString("daysOfWeekCsv", "1,2,3,4,5"),
                            startHour = b.optInt("startHour", 9),
                            startMinute = b.optInt("startMinute", 0),
                            endHour = b.optInt("endHour", 12),
                            endMinute = b.optInt("endMinute", 0),
                            calendarTitleMatch = b.optString("calendarTitleMatch", "").ifBlank { null },
                            escalatedPackagesDelimited = b.optString("escalatedPackagesDelimited", ""),
                        )
                    )
                }
            }
            dao.upsertFocusBlocks(list)
        }

        obj.optJSONArray("sessionHistory")?.let { arr ->
            for (i in 0 until arr.length()) {
                val s = arr.getJSONObject(i)
                dao.insertSessionHistory(
                    SessionHistoryV2Entity(
                        dateKey = s.getString("dateKey"),
                        packageName = s.getString("packageName"),
                        appLabel = s.optString("appLabel", s.getString("packageName")),
                        personaName = s.optString("personaName", "SENSEI"),
                        purpose = s.optString("purpose", ""),
                        plannedMinutes = s.optInt("plannedMinutes", 0),
                        actualMinutes = s.optInt("actualMinutes", 0),
                        outcome = s.optString("outcome", "KEPT"),
                        extensionMinutes = s.optInt("extensionMinutes", 0),
                        extensionReason = s.optString("extensionReason", "").ifBlank { null },
                        startedAtMs = s.optLong("startedAtMs", 0L),
                        endedAtMs = s.optLong("endedAtMs", 0L),
                    )
                )
            }
        }

        obj.optJSONArray("emergencyUnlocks")?.let { arr ->
            for (i in 0 until arr.length()) {
                val u = arr.getJSONObject(i)
                dao.insertEmergencyUnlock(
                    EmergencyUnlockEntity(
                        dateKey = u.getString("dateKey"),
                        packageName = u.getString("packageName"),
                        appLabel = u.optString("appLabel", u.getString("packageName")),
                        sentence = u.optString("sentence", ""),
                        unlockedAtMs = u.optLong("unlockedAtMs", 0L),
                    )
                )
            }
        }

        var importedRules = 0
        obj.optJSONArray("screenRules")?.let { arr ->
            val list = buildList {
                for (i in 0 until arr.length()) {
                    val r = arr.getJSONObject(i)
                    add(
                        ScreenRuleEntity(
                            id = r.getString("id"),
                            packageName = r.getString("packageName"),
                            screenLabel = r.getString("screenLabel"),
                            viewIdResourceName = r.getString("viewIdResourceName"),
                            requireSelected = r.optBoolean("requireSelected", false),
                            enabled = r.optBoolean("enabled", true),
                            updatedAtMs = r.optLong("updatedAtMs", System.currentTimeMillis()),
                        )
                    )
                }
            }
            dao.upsertScreenRules(list)
            importedRules = list.size
        }

        "Imported ${apps.size} apps, ${daily.size} daily rows, $importedTasks tasks, and $importedRules screen rules."
    }
}
