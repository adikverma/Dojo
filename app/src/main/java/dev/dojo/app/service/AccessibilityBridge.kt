package dev.dojo.app.service

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import java.lang.ref.WeakReference

data class DetectedScreen(
    val packageName: String,
    val screenLabel: String?,
    val updatedAtMs: Long,
)

/**
 * Lightweight in-process bridge connecting the optional DojoAccessibilityService
 * to MonitoringService and Compose UI without polling.
 */
object AccessibilityBridge {
    private var serviceRef: WeakReference<DojoAccessibilityService>? = null

    private val _isConnected = MutableStateFlow(false)
    val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()

    private val _windowOpenedEvents = MutableSharedFlow<String>(extraBufferCapacity = 16)
    val windowOpenedEvents: SharedFlow<String> = _windowOpenedEvents.asSharedFlow()

    private val _detectedScreen = MutableStateFlow<DetectedScreen?>(null)
    val detectedScreen: StateFlow<DetectedScreen?> = _detectedScreen.asStateFlow()

    private val _scopedPackages = MutableStateFlow<Set<String>>(emptySet())
    val scopedPackages: StateFlow<Set<String>> = _scopedPackages.asStateFlow()

    fun attach(service: DojoAccessibilityService) {
        serviceRef = WeakReference(service)
        _isConnected.value = true
    }

    fun detach(service: DojoAccessibilityService) {
        if (serviceRef?.get() === service) {
            serviceRef = null
            _isConnected.value = false
            _detectedScreen.value = null
            _scopedPackages.value = emptySet()
        }
    }

    fun updateScopedPackages(packages: Set<String>) {
        _scopedPackages.value = packages
    }

    fun reportWindowOpened(packageName: String) {
        _windowOpenedEvents.tryEmit(packageName)
    }

    fun reportDetectedScreen(packageName: String, screenLabel: String?) {
        _detectedScreen.value = DetectedScreen(
            packageName = packageName,
            screenLabel = screenLabel,
            updatedAtMs = System.currentTimeMillis(),
        )
    }

    /** Calls disableSelf() on the active AccessibilityService if connected. Returns true if invoked. */
    fun disableForPayments(): Boolean {
        val svc = serviceRef?.get() ?: return false
        svc.disableForPayments()
        return true
    }
}
