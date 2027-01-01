package dev.dojo.app.data.apps

import android.content.Context
import android.content.Intent
import dev.dojo.app.domain.allowlist.AllowList

data class LaunchableApp(
    val packageName: String,
    val label: String,
    val isAllowListed: Boolean,
)

class InstalledAppsRepository(private val context: Context) {
    fun listLaunchableApps(): List<LaunchableApp> {
        val pm = context.packageManager
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolved = pm.queryIntentActivities(intent, 0)
        return resolved
            .mapNotNull { info ->
                val pkg = info.activityInfo?.packageName ?: return@mapNotNull null
                val label = runCatching { info.loadLabel(pm).toString() }.getOrDefault(pkg)
                LaunchableApp(
                    packageName = pkg,
                    label = label,
                    isAllowListed = AllowList.isProtected(pkg),
                )
            }
            .distinctBy { it.packageName }
            .sortedBy { it.label.lowercase() }
    }
}
