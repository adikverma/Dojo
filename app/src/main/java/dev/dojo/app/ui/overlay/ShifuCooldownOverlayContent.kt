package dev.dojo.app.ui.overlay

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.unit.dp
import dev.dojo.app.domain.persona.PersonaCopy
import kotlinx.coroutines.delay

@Composable
fun ShifuCooldownOverlayContent(
    appLabel: String,
    remainingLabel: String,
    unlocksUsedToday: Int,
    onFocusChanged: (Boolean) -> Unit,
    onGoHome: () -> Unit,
    onEmergencyUnlock: (sentence: String) -> Unit,
) {
    var showUnlockFlow by remember { mutableStateOf(false) }
    var typedSentence by remember { mutableStateOf("") }
    var secondsLeft by remember { mutableIntStateOf(30) }
    val remainingUnlocks = (PersonaCopy.EMERGENCY_UNLOCK_MAX_PER_DAY - unlocksUsedToday).coerceAtLeast(0)
    val sentenceMatches = typedSentence.trim().equals(PersonaCopy.SHIFU_COMMITMENT_SENTENCE, ignoreCase = true)

    LaunchedEffect(showUnlockFlow, sentenceMatches) {
        if (showUnlockFlow && sentenceMatches && secondsLeft > 0) {
            while (secondsLeft > 0) {
                delay(1_000L)
                secondsLeft -= 1
            }
        } else if (!sentenceMatches) {
            secondsLeft = 30
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Shifu · Strict", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.error)
        Spacer(Modifier.height(10.dp))
        Text(
            PersonaCopy.cooldownPrompt(remainingLabel),
            style = MaterialTheme.typography.headlineSmall,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            "$appLabel is resting for 15 minutes. Emergency unlocks left today: $remainingUnlocks of ${PersonaCopy.EMERGENCY_UNLOCK_MAX_PER_DAY}.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        if (showUnlockFlow && remainingUnlocks > 0) {
            Spacer(Modifier.height(20.dp))
            Text("Type this exact sentence:", style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.height(6.dp))
            Text(PersonaCopy.SHIFU_COMMITMENT_SENTENCE, style = MaterialTheme.typography.bodyMedium)
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = typedSentence,
                onValueChange = { typedSentence = it },
                label = { Text("Commitment sentence") },
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { onFocusChanged(it.isFocused) },
            )
            Spacer(Modifier.height(12.dp))
            if (sentenceMatches && secondsLeft > 0) {
                Text(
                    "Wait ${secondsLeft}s before unlocking...",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            Spacer(Modifier.height(12.dp))
            OutlinedButton(
                onClick = { onEmergencyUnlock(typedSentence.trim()) },
                enabled = sentenceMatches && secondsLeft == 0,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(if (secondsLeft > 0) "Unlock (${secondsLeft}s)" else "Confirm emergency unlock")
            }
        }

        Spacer(Modifier.height(24.dp))
        Button(onClick = onGoHome, modifier = Modifier.fillMaxWidth()) {
            Text("Go Home")
        }
        if (!showUnlockFlow && remainingUnlocks > 0) {
            Spacer(Modifier.height(10.dp))
            OutlinedButton(
                onClick = { showUnlockFlow = true; onFocusChanged(true) },
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Emergency unlock ($remainingUnlocks left today)")
            }
        }
    }
}
