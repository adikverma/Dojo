package dev.dojo.app.ui.screens

import androidx.compose.foundation.clickable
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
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
import dev.dojo.app.data.apps.LaunchableApp
import dev.dojo.app.data.db.ManagedAppEntity
import dev.dojo.app.domain.persona.DefaultPurposes
import dev.dojo.app.domain.persona.Persona

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AppsScreen(
    launchableApps: List<LaunchableApp>,
    managedApps: List<ManagedAppEntity>,
    onUpsertApp: (ManagedAppEntity) -> Unit,
) {
    val byPkg = managedApps.associateBy { it.packageName }
    var editingApp by remember { mutableStateOf<LaunchableApp?>(null) }

    Column(modifier = Modifier.fillMaxWidth()) {
        Text("Controlled apps", style = MaterialTheme.typography.headlineSmall)
        Spacer(Modifier.height(4.dp))
        Text(
            "Tap any enabled app to set persona (Senpai, Sensei, Shifu), edit purposes, or add a daily budget.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(12.dp))

        LazyColumn(modifier = Modifier.fillMaxWidth()) {
            items(launchableApps, key = { it.packageName }) { item ->
                val saved = byPkg[item.packageName]
                val enabled = saved?.enabled == true
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable(enabled = !item.isAllowListed) { editingApp = item }
                        .padding(vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(item.label, style = MaterialTheme.typography.bodyLarge)
                        val detail = when {
                            item.isAllowListed -> "Protected safety allow list"
                            saved != null && saved.enabled -> buildString {
                                append(saved.personaName.lowercase().replaceFirstChar { it.uppercase() })
                                if (saved.dailyBudgetMinutes != null) {
                                    append(" · ${saved.dailyBudgetMinutes}m/day budget")
                                }
                            }
                            else -> item.packageName
                        }
                        Text(
                            detail,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (item.isAllowListed) MaterialTheme.colorScheme.primary
                            else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = enabled,
                        enabled = !item.isAllowListed,
                        onCheckedChange = { checked ->
                            onUpsertApp(
                                ManagedAppEntity(
                                    packageName = item.packageName,
                                    label = item.label,
                                    enabled = checked,
                                    personaName = saved?.personaName ?: Persona.SENSEI.name,
                                    purposesDelimited = saved?.purposesDelimited
                                        ?.takeIf { it.isNotBlank() }
                                        ?: DefaultPurposes.forPackage(item.packageName).joinToString("\n"),
                                    dailyBudgetMinutes = saved?.dailyBudgetMinutes,
                                )
                            )
                        },
                    )
                }
                HorizontalDivider()
            }
        }
    }

    val target = editingApp
    if (target != null) {
        val saved = byPkg[target.packageName]
        var enabled by remember(target.packageName) { mutableStateOf(saved?.enabled ?: true) }
        var persona by remember(target.packageName) {
            mutableStateOf(
                saved?.personaName?.let { runCatching { Persona.valueOf(it) }.getOrNull() }
                    ?: Persona.SENSEI
            )
        }
        var purposesText by remember(target.packageName) {
            mutableStateOf(
                saved?.purposesDelimited?.takeIf { it.isNotBlank() }
                    ?: DefaultPurposes.forPackage(target.packageName).joinToString("\n")
            )
        }
        var budgetText by remember(target.packageName) {
            mutableStateOf(saved?.dailyBudgetMinutes?.toString().orEmpty())
        }

        AlertDialog(
            onDismissRequest = { editingApp = null },
            title = { Text(target.label) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Control this app", style = MaterialTheme.typography.bodyMedium)
                        Switch(checked = enabled, onCheckedChange = { enabled = it })
                    }

                    Text("Strictness persona", style = MaterialTheme.typography.labelLarge)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Persona.entries.forEach { p ->
                            FilterChip(
                                selected = persona == p,
                                onClick = { persona = p },
                                label = { Text("${p.displayName} (${p.tierLabel})") },
                            )
                        }
                    }

                    OutlinedTextField(
                        value = budgetText,
                        onValueChange = { budgetText = it.filter(Char::isDigit).take(3) },
                        label = { Text("Daily budget (minutes, optional)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    OutlinedTextField(
                        value = purposesText,
                        onValueChange = { purposesText = it },
                        label = { Text("Purposes (one per line)") },
                        minLines = 3,
                        maxLines = 6,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    val cleanedPurposes = purposesText.lines()
                        .map { it.trim() }
                        .filter { it.isNotEmpty() }
                        .ifEmpty { DefaultPurposes.forPackage(target.packageName) }
                        .joinToString("\n")
                    onUpsertApp(
                        ManagedAppEntity(
                            packageName = target.packageName,
                            label = target.label,
                            enabled = enabled,
                            personaName = persona.name,
                            purposesDelimited = cleanedPurposes,
                            dailyBudgetMinutes = budgetText.toIntOrNull()?.takeIf { it > 0 },
                        )
                    )
                    editingApp = null
                }) {
                    Text("Save")
                }
            },
            dismissButton = {
                TextButton(onClick = { editingApp = null }) { Text("Cancel") }
            },
        )
    }
}
