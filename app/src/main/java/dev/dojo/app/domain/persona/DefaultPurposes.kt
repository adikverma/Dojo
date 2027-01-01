package dev.dojo.app.domain.persona

object DefaultPurposes {
    fun forPackage(packageName: String): List<String> = when (packageName.lowercase()) {
        "com.instagram.android" -> listOf(
            "Reply to messages",
            "Post",
            "Check stories",
            "Look something up",
            "Just browsing",
        )
        "com.snapchat.android" -> listOf(
            "Reply",
            "Send a snap",
            "Stories",
            "Browsing",
        )
        "com.google.android.youtube" -> listOf(
            "Specific video",
            "Learn",
            "Music or podcast",
            "Browsing",
        )
        "com.strava" -> listOf(
            "My activity",
            "Upload",
            "Friends",
            "Browsing",
        )
        else -> listOf(
            "Do one task",
            "Browsing",
        )
    }
}
