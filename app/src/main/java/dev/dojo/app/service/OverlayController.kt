package dev.dojo.app.service

import android.content.Context
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ComposeView
import dev.dojo.app.ui.theme.DojoTheme

class OverlayController(private val context: Context) {
    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())

    private var composeView: ComposeView? = null
    private var lifecycleOwner: OverlayLifecycleOwner? = null
    private var currentParams: WindowManager.LayoutParams? = null

    fun show(
        fullScreen: Boolean = true,
        focusableForInput: Boolean = true,
        content: @Composable (setInputFocus: (Boolean) -> Unit) -> Unit,
    ) {
        if (!Settings.canDrawOverlays(context)) return
        mainHandler.post {
            removeImmediate()
            runCatching {
                val owner = OverlayLifecycleOwner()
                val view = ComposeView(context).apply {
                    setContent {
                        DojoTheme {
                            content { wantsFocus -> updateFocusable(wantsFocus) }
                        }
                    }
                }
                val flags = if (focusableForInput) {
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                } else {
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                }
                val params = WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT,
                    if (fullScreen) WindowManager.LayoutParams.MATCH_PARENT else WindowManager.LayoutParams.WRAP_CONTENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    flags,
                    PixelFormat.TRANSLUCENT,
                ).apply {
                    gravity = if (fullScreen) Gravity.CENTER else Gravity.TOP
                    @Suppress("DEPRECATION")
                    softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                }
                owner.attachTo(view)
                windowManager.addView(view, params)
                composeView = view
                lifecycleOwner = owner
                currentParams = params
            }.onFailure {
                // Hard Rule #6: Fail open and clean up.
                removeImmediate()
            }
        }
    }

    private fun updateFocusable(wantsFocus: Boolean) {
        val view = composeView ?: return
        val params = currentParams ?: return
        val newFlags = if (wantsFocus) {
            params.flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE.inv()
        } else {
            params.flags or WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
        }
        if (newFlags != params.flags) {
            params.flags = newFlags
            runCatching { windowManager.updateViewLayout(view, params) }
        }
    }

    fun hide() {
        mainHandler.post { removeImmediate() }
    }

    private fun removeImmediate() {
        val view = composeView
        val owner = lifecycleOwner
        composeView = null
        lifecycleOwner = null
        currentParams = null
        if (view != null) {
            runCatching { windowManager.removeViewImmediate(view) }
        }
        owner?.destroy()
    }
}
