package dev.dojo.app.ui.overlay

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import dev.dojo.app.domain.persona.Persona
import dev.dojo.app.domain.persona.PersonaCopy

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CheckInOverlayContent(
    persona: Persona,
    appLabel: String,
    usedTodayMinutes: Int,
    nextDeadlineText: String?,
    purposes: List<String>,
    onFocusChanged: (Boolean) -> Unit,
    onConfirm: (purpose: String, minutes: Int) -> Unit,
    onNeverMind: () -> Unit,
) {
    var selectedPurpose by remember { mutableStateOf(purposes.firstOrNull().orEmpty()) }
    var selectedMinutes by remember { mutableStateOf<Int?>(5) }
    var customMinutes by remember { mutableStateOf("") }
    var errorText by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            text = "${persona.displayName} · ${persona.tierLabel}",
            style = MaterialTheme.typography.labelLarge,
            color = if (persona == Persona.SHIFU) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = PersonaCopy.checkInPrompt(persona, appLabel),
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onBackground,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = buildString {
                append("${usedTodayMinutes}m used today")
                if (!nextDeadlineText.isNullOrBlank()) {
                    append(" · Next deadline: $nextDeadlineText")
                }
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        Spacer(Modifier.height(24.dp))
        Text("Purpose", style = MaterialTheme.typography.titleSmall)
        Spacer(Modifier.height(8.dp))
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            purposes.forEach { purpose ->
                FilterChip(
                    selected = selectedPurpose == purpose,
                    onClick = { selectedPurpose = purpose; errorText = null },
                    label = { Text(purpose) },
                )
            }
        }

        Spacer(Modifier.height(20.dp))
        Text("Time limit", style = MaterialTheme.typography.titleSmall)
        Spacer(Modifier.height(8.dp))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(2, 5, 10, 15).forEach { mins ->
                FilterChip(
                    selected = selectedMinutes == mins,
                    onClick = { selectedMinutes = mins; customMinutes = ""; errorText = null },
                    label = { Text("${mins}m") },
                )
            }
            FilterChip(
                selected = selectedMinutes == null,
                onClick = { selectedMinutes = null; onFocusChanged(true) },
                label = { Text("Custom") },
            )
        }

        if (selectedMinutes == null) {
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = customMinutes,
                onValueChange = { customMinutes = it.filter(Char::isDigit).take(3); errorText = null },
                label = { Text("Minutes (1–180)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { onFocusChanged(it.isFocused) },
            )
        }

        if (errorText != null) {
            Spacer(Modifier.height(12.dp))
            Text(errorText.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(28.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(onClick = onNeverMind, modifier = Modifier.weight(1f)) {
                Text("Never mind")
            }
            Button(
                onClick = {
                    val mins = selectedMinutes ?: customMinutes.toIntOrNull()
                    if (selectedPurpose.isBlank()) {
                        errorText = "Select a purpose first."
                    } else if (mins == null || mins !in 1..180) {
                        errorText = "Enter 1 to 180 minutes."
                    } else {
                        onConfirm(selectedPurpose, mins)
                    }
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Start timer")
            }
        }
    }
}
