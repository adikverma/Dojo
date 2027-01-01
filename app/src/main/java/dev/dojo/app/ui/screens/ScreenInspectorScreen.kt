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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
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
import androidx.compose.ui.unit.dp
import dev.dojo.app.data.db.InspectedViewIdEntity
import dev.dojo.app.data.db.ManagedAppEntity
import dev.dojo.app.data.db.ScreenRuleEntity
import dev.dojo.app.domain.screen.ScreenClassifier
import java.util.UUID

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ScreenInspectorScreen(
    accessibilityConnected: Boolean,
    accessibilityPausedForPayments: Boolean,
    scopedPackages: Set<String>,
    detectedScreenLabel: String?,
    inspectorEnabled: Boolean,
    inspectorTargetPackage: String,
    managedApps: List<ManagedAppEntity>,
    inspectedViewIds: List<InspectedViewIdEntity>,
    screenRules: List<ScreenRuleEntity>,
    onToggleInspector: (Boolean) -> Unit,
    onSelectInspectorTarget: (String) -> Unit,
    onClearInspectedIds: () -> Unit,
    onPauseForPayments: () -> Unit,
    onOpenAccessibilitySettings: () -> Unit,
    onUpsertRule: (ScreenRuleEntity) -> Unit,
    onDeleteRule: (String) -> Unit,
) {
    val controlledApps = managedApps.filter { it.enabled }
    var editingRule by remember { mutableStateOf<ScreenRuleEntity?>(null) }
    var labelingCapture by remember { mutableStateOf<InspectedViewIdEntity?>(null) }
    var showNewRuleDialog by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Text("Screen Inspector", style = MaterialTheme.typography.headlineSmall)
            Spacer(Modifier.height(2.dp))
            Text(
                "Optional Phase 4 helper. Reads only view resource IDs and selected tabs inside controlled apps — never text, content descriptions, or screenshots.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        // Accessibility Service Status & Pause for Payments
        item {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = if (accessibilityConnected) {
                        MaterialTheme.colorScheme.primaryContainer
                    } else {
                        MaterialTheme.colorScheme.surface
                    },
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        when {
                            accessibilityConnected -> "Connected · idle polling paused"
                            accessibilityPausedForPayments -> "Paused for payments"
                            else -> "Off · Phase 1–3 fallback active"
                        },
                        style = MaterialTheme.typography.titleSmall,
                        color = if (accessibilityConnected) MaterialTheme.colorScheme.onPrimaryContainer
                        else MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        if (accessibilityConnected) {
                            "Scoped dynamically to ${scopedPackages.size} controlled app(s). Banking, dialer, and system apps are excluded. Usage events are read only during active sessions."
                        } else {
                            "All Phase 1–3 features keep working normally without this service."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (!detectedScreenLabel.isNullOrBlank()) {
                        Text(
                            "Last detected screen: $detectedScreenLabel",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        if (accessibilityConnected) {
                            Button(onClick = onPauseForPayments, modifier = Modifier.weight(1f)) {
                                Text("Pause for payments")
                            }
                        } else {
                            Button(onClick = onOpenAccessibilitySettings, modifier = Modifier.weight(1f)) {
                                Text("Open Accessibility Settings")
                            }
                        }
                    }

                    if (!accessibilityConnected) {
                        Text(
                            "How to re-enable:\n1. Open Accessibility Settings.\n2. Tap Downloaded apps -> Dojo — Screen identifier.\n3. Toggle Use Dojo — Screen identifier ON.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        // Inspector recording toggle
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Record view IDs", style = MaterialTheme.typography.titleSmall)
                            Text(
                                "Turn on, open a screen in a controlled app, then return here to label it.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(
                            checked = inspectorEnabled,
                            enabled = accessibilityConnected,
                            onCheckedChange = onToggleInspector,
                        )
                    }

                    if (controlledApps.isNotEmpty()) {
                        Text("Target app", style = MaterialTheme.typography.labelMedium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = inspectorTargetPackage.isBlank(),
                                onClick = { onSelectInspectorTarget("") },
                                label = { Text("All controlled") },
                            )
                            controlledApps.forEach { app ->
                                FilterChip(
                                    selected = inspectorTargetPackage == app.packageName,
                                    onClick = { onSelectInspectorTarget(app.packageName) },
                                    label = { Text(app.label) },
                                )
                            }
                        }
                    }
                }
            }
        }

        // Captured View IDs
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Captured view IDs (${inspectedViewIds.size})", style = MaterialTheme.typography.titleSmall)
                if (inspectedViewIds.isNotEmpty()) {
                    TextButton(onClick = onClearInspectedIds) { Text("Clear") }
                }
            }
        }

        if (inspectedViewIds.isEmpty()) {
            item {
                Text(
                    "No view IDs recorded yet. Enable Dojo — Screen identifier, switch Record view IDs ON, and open Reels, Stories, Chat, Feed, or Shorts.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            items(inspectedViewIds.take(40), key = { "${it.packageName}::${it.viewIdResourceName}" }) { item ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(item.viewIdResourceName, style = MaterialTheme.typography.bodyMedium)
                        Text(
                            buildString {
                                append(item.packageName)
                                append(" · seen ${item.seenCount}x")
                                if (item.isSelectedTab) append(" · Selected tab")
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    OutlinedButton(onClick = { labelingCapture = item }) {
                        Text("Label")
                    }
                }
                HorizontalDivider()
            }
        }

        // Editable Screen Rules in Room
        item {
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Screen rules (${screenRules.size})", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Stored locally in Room so you can update IDs after app updates.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedButton(onClick = { showNewRuleDialog = true }) {
                    Icon(Icons.Outlined.Add, contentDescription = null)
                    Text(" Rule")
                }
            }
        }

        if (screenRules.isEmpty()) {
            item {
                Text(
                    "No rules yet. Label a captured view ID or add one manually.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            items(screenRules, key = { it.id }) { rule ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "${rule.screenLabel} · ${if (rule.requireSelected) "Tab selected" else "ID present"}",
                            style = MaterialTheme.typography.bodyLarge,
                        )
                        Text(
                            "${rule.packageName}\n${rule.viewIdResourceName}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = rule.enabled,
                        onCheckedChange = { onUpsertRule(rule.copy(enabled = it, updatedAtMs = System.currentTimeMillis())) },
                    )
                    IconButton(onClick = { editingRule = rule }) {
                        Icon(Icons.Outlined.Edit, contentDescription = "Edit rule")
                    }
                    IconButton(onClick = { onDeleteRule(rule.id) }) {
                        Icon(Icons.Outlined.Delete, contentDescription = "Delete rule")
                    }
                }
                HorizontalDivider()
            }
        }

        item { Spacer(Modifier.height(16.dp)) }
    }

    val capture = labelingCapture
    if (capture != null) {
        ScreenRuleEditorDialog(
            title = "Label view ID",
            initialPackage = capture.packageName,
            initialViewId = capture.viewIdResourceName,
            initialLabel = "Reels",
            initialRequireSelected = capture.isSelectedTab,
            onDismiss = { labelingCapture = null },
            onSave = { pkg, viewId, label, requireSelected ->
                onUpsertRule(
                    ScreenRuleEntity(
                        id = UUID.randomUUID().toString(),
                        packageName = pkg,
                        screenLabel = label,
                        viewIdResourceName = viewId,
                        requireSelected = requireSelected,
                        enabled = true,
                        updatedAtMs = System.currentTimeMillis(),
                    )
                )
                labelingCapture = null
            },
        )
    }

    val existing = editingRule
    if (existing != null) {
        ScreenRuleEditorDialog(
            title = "Edit screen rule",
            initialPackage = existing.packageName,
            initialViewId = existing.viewIdResourceName,
            initialLabel = existing.screenLabel,
            initialRequireSelected = existing.requireSelected,
            onDismiss = { editingRule = null },
            onSave = { pkg, viewId, label, requireSelected ->
                onUpsertRule(
                    existing.copy(
                        packageName = pkg,
                        viewIdResourceName = viewId,
                        screenLabel = label,
                        requireSelected = requireSelected,
                        updatedAtMs = System.currentTimeMillis(),
                    )
                )
                editingRule = null
            },
        )
    }

    if (showNewRuleDialog) {
        val defaultPkg = controlledApps.firstOrNull()?.packageName ?: "com.instagram.android"
        ScreenRuleEditorDialog(
            title = "New screen rule",
            initialPackage = defaultPkg,
            initialViewId = "",
            initialLabel = "Reels",
            initialRequireSelected = true,
            onDismiss = { showNewRuleDialog = false },
            onSave = { pkg, viewId, label, requireSelected ->
                onUpsertRule(
                    ScreenRuleEntity(
                        id = UUID.randomUUID().toString(),
                        packageName = pkg,
                        screenLabel = label,
                        viewIdResourceName = viewId,
                        requireSelected = requireSelected,
                        enabled = true,
                        updatedAtMs = System.currentTimeMillis(),
                    )
                )
                showNewRuleDialog = false
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ScreenRuleEditorDialog(
    title: String,
    initialPackage: String,
    initialViewId: String,
    initialLabel: String,
    initialRequireSelected: Boolean,
    onDismiss: () -> Unit,
    onSave: (packageName: String, viewId: String, label: String, requireSelected: Boolean) -> Unit,
) {
    var packageName by remember { mutableStateOf(initialPackage) }
    var viewId by remember { mutableStateOf(initialViewId) }
    var label by remember { mutableStateOf(initialLabel) }
    var requireSelected by remember { mutableStateOf(initialRequireSelected) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = packageName,
                    onValueChange = { packageName = it },
                    label = { Text("Package name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = viewId,
                    onValueChange = { viewId = it },
                    label = { Text("View resource ID") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text("Screen label", style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    ScreenClassifier.PRESET_LABELS.forEach { preset ->
                        FilterChip(
                            selected = label.equals(preset, ignoreCase = true),
                            onClick = { label = preset },
                            label = { Text(preset) },
                        )
                    }
                }
                OutlinedTextField(
                    value = label,
                    onValueChange = { label = it },
                    label = { Text("Custom label") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Require tab selected", style = MaterialTheme.typography.bodyMedium)
                    Switch(checked = requireSelected, onCheckedChange = { requireSelected = it })
                }
            }
        },
        confirmButton = {
            Button(
                enabled = packageName.isNotBlank() && viewId.isNotBlank() && label.isNotBlank(),
                onClick = { onSave(packageName.trim(), viewId.trim(), label.trim(), requireSelected) },
            ) {
                Text("Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        },
    )
}
