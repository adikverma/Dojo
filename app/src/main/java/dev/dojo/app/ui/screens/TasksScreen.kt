package dev.dojo.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.dojo.app.data.db.FocusBlockEntity
import dev.dojo.app.data.db.ManagedAppEntity
import dev.dojo.app.data.db.TaskEntity
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TasksScreen(
    tasks: List<TaskEntity>,
    focusBlocks: List<FocusBlockEntity>,
    managedApps: List<ManagedAppEntity>,
    onUpsertTask: (TaskEntity) -> Unit,
    onDeleteTask: (String) -> Unit,
    onUpsertFocusBlock: (FocusBlockEntity) -> Unit,
    onDeleteFocusBlock: (String) -> Unit,
) {
    var showTaskDialog by remember { mutableStateOf(false) }
    var showFocusDialog by remember { mutableStateOf(false) }
    val zone = ZoneId.systemDefault()
    val dueFmt = DateTimeFormatter.ofPattern("EEE MMM d · HH:mm")

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text("Tasks & focus", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        "Only the single next reminder is scheduled.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedButton(onClick = { showTaskDialog = true }) {
                    Icon(Icons.Outlined.Add, contentDescription = null)
                    Text(" Task")
                }
            }
            Spacer(Modifier.height(8.dp))
        }

        if (tasks.isEmpty()) {
            item {
                Text(
                    "No tasks yet. Add one so check-in overlays show your next deadline.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            items(tasks, key = { "task-${it.id}" }) { task ->
                val due = Instant.ofEpochMilli(task.deadlineMs).atZone(zone).format(dueFmt)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Checkbox(
                        checked = task.completed,
                        onCheckedChange = { checked -> onUpsertTask(task.copy(completed = checked)) },
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(task.title, style = MaterialTheme.typography.bodyLarge)
                        Text(
                            "${task.priority} · ${task.estimateMinutes}m · Due $due · Remind ${task.reminderLeadMinutes}m before",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    IconButton(onClick = { onDeleteTask(task.id) }) {
                        Icon(Icons.Outlined.Delete, contentDescription = "Delete task")
                    }
                }
                HorizontalDivider()
            }
        }

        item {
            Spacer(Modifier.height(16.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Focus blocks", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Escalate selected apps to Shifu during Study, Work, or Sleep hours.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedButton(onClick = { showFocusDialog = true }) {
                    Icon(Icons.Outlined.Add, contentDescription = null)
                    Text(" Block")
                }
            }
            Spacer(Modifier.height(6.dp))
        }

        if (focusBlocks.isEmpty()) {
            item {
                Text(
                    "No focus blocks configured.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            items(focusBlocks, key = { "focus-${it.id}" }) { block ->
                val window = "%02d:%02d–%02d:%02d".format(
                    block.startHour, block.startMinute, block.endHour, block.endMinute
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("${block.label} (${block.kind})", style = MaterialTheme.typography.bodyLarge)
                        Text(
                            "$window · ${block.escalatedPackagesDelimited.lines().filter { it.isNotBlank() }.size} apps" +
                                (block.calendarTitleMatch?.takeIf { it.isNotBlank() }?.let { " · Cal: \"$it\"" }.orEmpty()),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = block.enabled,
                        onCheckedChange = { onUpsertFocusBlock(block.copy(enabled = it)) },
                    )
                    IconButton(onClick = { onDeleteFocusBlock(block.id) }) {
                        Icon(Icons.Outlined.Delete, contentDescription = "Delete block")
                    }
                }
                HorizontalDivider()
            }
        }

        item { Spacer(Modifier.height(16.dp)) }
    }

    if (showTaskDialog) {
        var title by remember { mutableStateOf("") }
        var notes by remember { mutableStateOf("") }
        var hoursFromNow by remember { mutableStateOf("4") }
        var estimate by remember { mutableStateOf("30") }
        var lead by remember { mutableStateOf("15") }
        var priority by remember { mutableStateOf("MEDIUM") }
        var repeat by remember { mutableStateOf("NONE") }

        AlertDialog(
            onDismissRequest = { showTaskDialog = false },
            title = { Text("New task") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = title,
                        onValueChange = { title = it },
                        label = { Text("Task title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Notes (optional)") },
                        maxLines = 2,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = hoursFromNow,
                            onValueChange = { hoursFromNow = it.filter(Char::isDigit).take(3) },
                            label = { Text("Due in (hrs)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = estimate,
                            onValueChange = { estimate = it.filter(Char::isDigit).take(3) },
                            label = { Text("Est. (min)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f),
                        )
                    }
                    OutlinedTextField(
                        value = lead,
                        onValueChange = { lead = it.filter(Char::isDigit).take(3) },
                        label = { Text("Remind before (min)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text("Priority", style = MaterialTheme.typography.labelMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("HIGH", "MEDIUM", "LOW").forEach { p ->
                            FilterChip(selected = priority == p, onClick = { priority = p }, label = { Text(p) })
                        }
                    }
                    Text("Repeat", style = MaterialTheme.typography.labelMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("NONE", "DAILY", "WEEKDAYS", "WEEKLY").forEach { r ->
                            FilterChip(selected = repeat == r, onClick = { repeat = r }, label = { Text(r) })
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = title.isNotBlank(),
                    onClick = {
                        val hrs = (hoursFromNow.toLongOrNull() ?: 4L).coerceAtLeast(1L)
                        onUpsertTask(
                            TaskEntity(
                                id = UUID.randomUUID().toString(),
                                title = title.trim(),
                                notes = notes.trim(),
                                deadlineMs = System.currentTimeMillis() + hrs * 3_600_000L,
                                priority = priority,
                                estimateMinutes = (estimate.toIntOrNull() ?: 30).coerceIn(5, 480),
                                repeatRule = repeat,
                                reminderLeadMinutes = (lead.toIntOrNull() ?: 15).coerceIn(0, 1440),
                                completed = false,
                            )
                        )
                        showTaskDialog = false
                    },
                ) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showTaskDialog = false }) { Text("Cancel") } },
        )
    }

    if (showFocusDialog) {
        var label by remember { mutableStateOf("Study block") }
        var kind by remember { mutableStateOf("STUDY") }
        var startHour by remember { mutableStateOf("9") }
        var endHour by remember { mutableStateOf("12") }
        var calKeyword by remember { mutableStateOf("") }
        val controlled = managedApps.filter { it.enabled }
        var selectedPkgs by remember { mutableStateOf(controlled.map { it.packageName }.toSet()) }

        AlertDialog(
            onDismissRequest = { showFocusDialog = false },
            title = { Text("New focus block") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = label,
                        onValueChange = { label = it },
                        label = { Text("Label") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("STUDY", "WORK", "SLEEP").forEach { k ->
                            FilterChip(selected = kind == k, onClick = { kind = k }, label = { Text(k) })
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = startHour,
                            onValueChange = { startHour = it.filter(Char::isDigit).take(2) },
                            label = { Text("Start hour (0-23)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = endHour,
                            onValueChange = { endHour = it.filter(Char::isDigit).take(2) },
                            label = { Text("End hour (0-23)") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(1f),
                        )
                    }
                    OutlinedTextField(
                        value = calKeyword,
                        onValueChange = { calKeyword = it },
                        label = { Text("Calendar title match (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (controlled.isNotEmpty()) {
                        Text("Escalate to Shifu:", style = MaterialTheme.typography.labelMedium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            controlled.forEach { app ->
                                val sel = app.packageName in selectedPkgs
                                FilterChip(
                                    selected = sel,
                                    onClick = {
                                        selectedPkgs = if (sel) selectedPkgs - app.packageName
                                        else selectedPkgs + app.packageName
                                    },
                                    label = { Text(app.label) },
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = label.isNotBlank(),
                    onClick = {
                        val daysCsv = if (kind == "SLEEP") "0,1,2,3,4,5,6" else "1,2,3,4,5"
                        onUpsertFocusBlock(
                            FocusBlockEntity(
                                id = UUID.randomUUID().toString(),
                                label = label.trim(),
                                kind = kind,
                                enabled = true,
                                daysOfWeekCsv = daysCsv,
                                startHour = (startHour.toIntOrNull() ?: 9).coerceIn(0, 23),
                                startMinute = 0,
                                endHour = (endHour.toIntOrNull() ?: 12).coerceIn(0, 23),
                                endMinute = 0,
                                calendarTitleMatch = calKeyword.trim().ifBlank { null },
                                escalatedPackagesDelimited = selectedPkgs.joinToString("\n"),
                            )
                        )
                        showFocusDialog = false
                    },
                ) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showFocusDialog = false }) { Text("Cancel") } },
        )
    }
}
