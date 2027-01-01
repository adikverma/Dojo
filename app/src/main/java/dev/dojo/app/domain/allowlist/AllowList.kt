package dev.dojo.app.domain.allowlist

/**
 * Hard Rule #5: Fixed safety allow list. Never editable by user or persona rules.
 * Hard Rule #6: Blank or unknown package names fail open (return true).
 */
object AllowList {
    private val exactPackages = setOf(
        "dev.dojo.app",
        "android",
        "com.android.systemui",
        "com.android.settings",
        "com.google.android.settings.intelligence",
        "com.android.permissioncontroller",
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.incallui",
        "com.android.phone",
        "com.android.emergency",
        "com.google.android.apps.safetyhub",
        "com.google.android.apps.messaging",
        "com.android.mms",
        "com.google.android.apps.nexuslauncher",
        "com.android.launcher3",
        "com.google.android.apps.walletnfcrel",
        "com.google.android.apps.nbu.paisa.user",
        "com.chase.sig.android",
        "com.infonow.bofa",
        "com.wf.wellsfargomobile",
        "com.monzo.android",
        "com.revolut.revolut",
        "com.starlingbank.android",
        "com.hdfcbank.payzapp",
        "com.csam.icici.bank.imobile",
    )

    private val protectedKeywords = listOf(
        ".dialer",
        ".incallui",
        ".emergency",
        ".safetyhub",
        ".launcher",
        ".systemui",
        ".bank",
        ".wallet",
        ".payments",
        ".pay",
    )

    fun isProtected(packageName: String?): Boolean {
        if (packageName.isNullOrBlank()) return true // Fail open
        val normalized = packageName.trim().lowercase()
        if (normalized in exactPackages) return true
        return protectedKeywords.any { normalized.contains(it) }
    }
}
