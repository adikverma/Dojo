package dev.dojo.app.domain.screen

/**
 * Minimal node observation captured by DojoAccessibilityService.
 * Strictly resource ID + selection flag only — NEVER text, contentDescription, or screenshots.
 */
data class ObservedNodeId(
    val viewIdResourceName: String,
    val isSelected: Boolean,
)

/** Editable screen classification rule stored in Room (never hard-coded). */
data class ScreenRule(
    val id: String,
    val packageName: String,
    val screenLabel: String, // e.g. Chat, Reels, Stories, Feed, Shorts
    val viewIdResourceName: String,
    val requireSelected: Boolean,
    val enabled: Boolean = true,
)

data class ScreenMatch(
    val ruleId: String,
    val packageName: String,
    val screenLabel: String,
    val matchedViewId: String,
    val matchedBySelection: Boolean,
)

object ScreenClassifier {
    val PRESET_LABELS = listOf("Chat", "Reels", "Stories", "Feed", "Shorts")

    /**
     * Classifies the currently visible screen inside [packageName] using user-editable [rules].
     * Prefers selected-tab matches (`requireSelected = true`) over generic view-ID presence matches.
     * Returns null when no enabled rule matches (fails open cleanly).
     */
    fun classify(
        packageName: String,
        observedNodes: List<ObservedNodeId>,
        rules: List<ScreenRule>,
    ): ScreenMatch? {
        if (packageName.isBlank() || observedNodes.isEmpty() || rules.isEmpty()) return null
        val pkg = packageName.trim().lowercase()

        val selectedIds = observedNodes
            .asSequence()
            .filter { it.isSelected && it.viewIdResourceName.isNotBlank() }
            .map { it.viewIdResourceName.trim() }
            .toSet()

        val allIds = observedNodes
            .asSequence()
            .filter { it.viewIdResourceName.isNotBlank() }
            .map { it.viewIdResourceName.trim() }
            .toSet()

        val applicable = rules.filter {
            it.enabled &&
                it.packageName.trim().lowercase() == pkg &&
                it.viewIdResourceName.isNotBlank() &&
                it.screenLabel.isNotBlank()
        }
        if (applicable.isEmpty()) return null

        // Priority 1: selected tab rules (highest precision for bottom-nav apps like IG / YouTube).
        applicable
            .filter { it.requireSelected }
            .firstOrNull { it.viewIdResourceName.trim() in selectedIds }
            ?.let { rule ->
                return ScreenMatch(
                    ruleId = rule.id,
                    packageName = packageName,
                    screenLabel = rule.screenLabel.trim(),
                    matchedViewId = rule.viewIdResourceName.trim(),
                    matchedBySelection = true,
                )
            }

        // Priority 2: presence rules (unique container/viewer IDs such as Reels player or Stories tray).
        applicable
            .filterNot { it.requireSelected }
            .firstOrNull { it.viewIdResourceName.trim() in allIds }
            ?.let { rule ->
                return ScreenMatch(
                    ruleId = rule.id,
                    packageName = packageName,
                    screenLabel = rule.screenLabel.trim(),
                    matchedViewId = rule.viewIdResourceName.trim(),
                    matchedBySelection = false,
                )
            }

        return null
    }
}
