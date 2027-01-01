package dev.dojo.app.data.calendar

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CalendarContract
import androidx.core.content.ContextCompat

data class SyncedCalendarEvent(
    val id: String,
    val title: String,
    val calendarName: String,
    val startMs: Long,
    val endMs: Long,
)

class CalendarReader(private val context: Context) {
    fun hasReadPermission(): Boolean = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.READ_CALENDAR,
    ) == PackageManager.PERMISSION_GRANTED

    /** Reads only already-synced calendar instances between [windowStartMs] and [windowEndMs]. */
    fun readEvents(windowStartMs: Long, windowEndMs: Long): List<SyncedCalendarEvent> {
        if (!hasReadPermission()) return emptyList()
        val builder = CalendarContract.Instances.CONTENT_URI.buildUpon()
        ContentUris.appendId(builder, windowStartMs)
        ContentUris.appendId(builder, windowEndMs)

        val projection = arrayOf(
            CalendarContract.Instances.EVENT_ID,
            CalendarContract.Instances.TITLE,
            CalendarContract.Instances.CALENDAR_DISPLAY_NAME,
            CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY,
        )

        return runCatching {
            val events = mutableListOf<SyncedCalendarEvent>()
            context.contentResolver.query(
                builder.build(),
                projection,
                "${CalendarContract.Instances.ALL_DAY} = 0",
                null,
                "${CalendarContract.Instances.BEGIN} ASC",
            )?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.EVENT_ID)
                val titleCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.TITLE)
                val calCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.CALENDAR_DISPLAY_NAME)
                val beginCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.BEGIN)
                val endCol = cursor.getColumnIndexOrThrow(CalendarContract.Instances.END)
                while (cursor.moveToNext()) {
                    val title = cursor.getString(titleCol).orEmpty().ifBlank { "Untitled event" }
                    val begin = cursor.getLong(beginCol)
                    val end = cursor.getLong(endCol)
                    if (end > begin) {
                        events += SyncedCalendarEvent(
                            id = "${cursor.getLong(idCol)}-$begin",
                            title = title,
                            calendarName = cursor.getString(calCol).orEmpty(),
                            startMs = begin,
                            endMs = end,
                        )
                    }
                }
            }
            events
        }.getOrDefault(emptyList())
    }
}
