package dev.dojo.app.service

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import dev.dojo.app.DojoApplication
import dev.dojo.app.data.db.InspectedViewIdEntity
import dev.dojo.app.domain.allowlist.AllowList
import dev.dojo.app.domain.screen.ObservedNodeId
import dev.dojo.app.domain.screen.ScreenClassifier
import dev.dojo.app.domain.screen.ScreenRule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/**
 * Optional Phase 4 AccessibilityService.
 * - Scoped dynamically via serviceInfo.packageNames to ONLY enabled, non-allow-listed controlled apps.
 * - Does NOT declare isAccessibilityTool.
 * - Reads ONLY viewIdResourceName and isSelected (never text, contentDescription, hintText, or screenshots).
 * - Disables itself cleanly when the user taps "Pause for payments".
 */
class DojoAccessibilityService : AccessibilityService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    @Volatile private var controlledPackages: Set<String> = emptySet()
    @Volatile private var cachedRules: List<ScreenRule> = emptyList()
    @Volatile private var inspectorEnabled: Boolean = false
    @Volatile private var inspectorTargetPkg: String = ""
    @Volatile private var lastInspectedPersistMs: Long = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        val app = application as? DojoApplication ?: return
        AccessibilityBridge.attach(this)

        // Clear any prior "paused for payments" banner now that the user re-enabled the service.
        serviceScope.launch {
            runCatching { app.preferences.setAccessibilityPausedForPayments(false) }
        }

        // Dynamically scope serviceInfo.packageNames to ONLY controlled, non-allow-listed apps.
        serviceScope.launch {
            app.database.dao().observeManagedApps().collect { apps ->
                val allowed = apps
                    .filter { it.enabled && !AllowList.isProtected(it.packageName) }
                    .map { it.packageName }
                    .toSet()
                controlledPackages = allowed
                AccessibilityBridge.updateScopedPackages(allowed)
                applyDynamicPackageScope(allowed)
            }
        }

        // Keep editable Room screen rules in memory for fast zero-I/O event matching.
        serviceScope.launch {
            app.database.dao().observeScreenRules().collect { entities ->
                cachedRules = entities.map { it.toDomain() }
            }
        }

        // Track Screen Inspector preferences.
        serviceScope.launch {
            combine(
                app.preferences.inspectorEnabled,
                app.preferences.inspectorTargetPackage,
            ) { enabled, target -> enabled to target }.collect { (enabled, target) ->
                inspectorEnabled = enabled
                inspectorTargetPkg = target
            }
        }
    }

    private fun applyDynamicPackageScope(packages: Set<String>) {
        runCatching {
            val info = serviceInfo ?: return
            // CRITICAL: null or empty packageNames on Android delivers events from ALL apps.
            // Use a nonexistent sentinel when zero controlled apps are enabled.
            info.packageNames = if (packages.isEmpty()) {
                arrayOf(DISABLED_SENTINEL_PKG)
            } else {
                packages.toTypedArray()
            }
            serviceInfo = info
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg.isBlank() || AllowList.isProtected(pkg)) return
        if (pkg !in controlledPackages) return

        // Notify MonitoringService so it wakes from idle only when a controlled app opens.
        if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            AccessibilityBridge.reportWindowOpened(pkg)
        }

        val observed = collectViewIdsOnly(event)
        if (observed.isEmpty()) return

        val match = ScreenClassifier.classify(pkg, observed, cachedRules)
        AccessibilityBridge.reportDetectedScreen(pkg, match?.screenLabel)

        if (inspectorEnabled && (inspectorTargetPkg.isBlank() || inspectorTargetPkg == pkg)) {
            val now = System.currentTimeMillis()
            if (now - lastInspectedPersistMs >= INSPECTOR_DEBOUNCE_MS) {
                lastInspectedPersistMs = now
                persistInspectedIds(pkg, observed, now)
            }
        }
    }

    /**
     * Traverses a bounded subset of nodes and extracts ONLY `viewIdResourceName` and `isSelected`.
     * Deliberately NEVER reads `text`, `contentDescription`, `hintText`, or screenshots.
     */
    private fun collectViewIdsOnly(event: AccessibilityEvent): List<ObservedNodeId> {
        val result = mutableListOf<ObservedNodeId>()
        val seenKeys = mutableSetOf<String>()

        fun record(node: AccessibilityNodeInfo?) {
            if (node == null) return
            val id = node.viewIdResourceName ?: return
            if (id.isBlank()) return
            val selected = node.isSelected
            val key = "$id#$selected"
            if (seenKeys.add(key)) {
                result += ObservedNodeId(viewIdResourceName = id, isSelected = selected)
            }
        }

        if (event.eventType == AccessibilityEvent.TYPE_VIEW_SELECTED) {
            record(event.source)
        }

        val root = runCatching { rootInActiveWindow }.getOrNull() ?: return result
        val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
        queue.add(root to 0)
        var visited = 0

        while (queue.isNotEmpty() && visited < MAX_NODES_PER_EVENT) {
            val (node, depth) = queue.removeFirst()
            visited += 1
            record(node)
            if (depth >= MAX_DEPTH_PER_EVENT) continue
            val childCount = node.childCount
            for (i in 0 until childCount) {
                val child = runCatching { node.getChild(i) }.getOrNull() ?: continue
                queue.add(child to (depth + 1))
            }
        }
        return result
    }

    private fun persistInspectedIds(pkg: String, observed: List<ObservedNodeId>, nowMs: Long) {
        val app = application as? DojoApplication ?: return
        val dao = app.database.dao()
        serviceScope.launch {
            // Group so if any node with an ID is selected, we retain isSelectedTab = true.
            val grouped = observed.groupBy { it.viewIdResourceName }
            for ((viewId, items) in grouped) {
                val anySelected = items.any { it.isSelected }
                runCatching {
                    val existing = dao.getInspectedViewId(pkg, viewId)
                    dao.upsertInspectedViewId(
                        InspectedViewIdEntity(
                            packageName = pkg,
                            viewIdResourceName = viewId,
                            isSelectedTab = anySelected || (existing?.isSelectedTab == true),
                            seenCount = (existing?.seenCount ?: 0) + 1,
                            lastSeenAtMs = nowMs,
                        )
                    )
                }
            }
        }
    }

    fun disableForPayments() {
        val app = application as? DojoApplication
        if (app != null) {
            serviceScope.launch {
                runCatching {
                    app.preferences.setAccessibilityPausedForPayments(true)
                    app.preferences.setInspectorEnabled(false)
                }
            }
        }
        AccessibilityBridge.detach(this)
        runCatching { disableSelf() }
    }

    override fun onInterrupt() {
        // No persistent speech/feedback resources to interrupt.
    }

    override fun onUnbind(intent: Intent?): Boolean {
        AccessibilityBridge.detach(this)
        serviceScope.cancel()
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        AccessibilityBridge.detach(this)
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val DISABLED_SENTINEL_PKG = "dev.dojo.app.no_controlled_apps"
        private const val MAX_NODES_PER_EVENT = 220
        private const val MAX_DEPTH_PER_EVENT = 12
        private const val INSPECTOR_DEBOUNCE_MS = 1_000L
    }
}
