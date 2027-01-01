package dev.dojo.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DojoColors = lightColorScheme(
    primary = Color(0xFF235347),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE8F0ED),
    onPrimaryContainer = Color(0xFF132E27),
    background = Color(0xFFF6F6F3),
    onBackground = Color(0xFF171917),
    surface = Color.White,
    onSurface = Color(0xFF171917),
    surfaceVariant = Color(0xFFEEEEEA),
    onSurfaceVariant = Color(0xFF585D59),
    outline = Color(0xFFE2E4DF),
    error = Color(0xFFA62E2E),
)

@Composable
fun DojoTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DojoColors,
        typography = Typography(),
        content = content,
    )
}
