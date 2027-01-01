package dev.dojo.app.domain.screen

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ScreenClassifierTest {
    private val igPkg = "com.instagram.android"

    private val rules = listOf(
        ScreenRule("r1", igPkg, "Reels", "$igPkg:id/clips_tab", requireSelected = true),
        ScreenRule("r2", igPkg, "Feed", "$igPkg:id/feed_tab", requireSelected = true),
        ScreenRule("r3", igPkg, "Chat", "$igPkg:id/direct_thread_list", requireSelected = false),
        ScreenRule("r4", igPkg, "Stories", "$igPkg:id/reel_viewer_root", requireSelected = false, enabled = false),
        ScreenRule("r5", "com.google.android.youtube", "Shorts", "com.google.android.youtube:id/shorts_tab", requireSelected = true),
    )

    @Test
    fun prefersSelectedTabRuleOverPresenceRule() {
        val observed = listOf(
            ObservedNodeId("$igPkg:id/direct_thread_list", isSelected = false),
            ObservedNodeId("$igPkg:id/clips_tab", isSelected = true),
            ObservedNodeId("$igPkg:id/feed_tab", isSelected = false),
        )
        val match = ScreenClassifier.classify(igPkg, observed, rules)
        assertEquals("Reels", match?.screenLabel)
        assertEquals(true, match?.matchedBySelection)
    }

    @Test
    fun doesNotMatchSelectedRuleWhenTabIsUnselected() {
        val observed = listOf(
            ObservedNodeId("$igPkg:id/clips_tab", isSelected = false),
            ObservedNodeId("$igPkg:id/feed_tab", isSelected = false),
        )
        assertNull(ScreenClassifier.classify(igPkg, observed, rules))
    }

    @Test
    fun matchesPresenceRuleWhenTabRuleDoesNotFire() {
        val observed = listOf(
            ObservedNodeId("$igPkg:id/direct_thread_list", isSelected = false),
            ObservedNodeId("$igPkg:id/clips_tab", isSelected = false),
        )
        val match = ScreenClassifier.classify(igPkg, observed, rules)
        assertEquals("Chat", match?.screenLabel)
        assertEquals(false, match?.matchedBySelection)
    }

    @Test
    fun ignoresDisabledAndOtherPackageRules() {
        val observed = listOf(
            ObservedNodeId("$igPkg:id/reel_viewer_root", isSelected = false),
            ObservedNodeId("com.google.android.youtube:id/shorts_tab", isSelected = true),
        )
        assertNull(ScreenClassifier.classify(igPkg, observed, rules))
    }

    @Test
    fun failsOpenOnEmptyInputs() {
        assertNull(ScreenClassifier.classify("", emptyList(), rules))
        assertNull(ScreenClassifier.classify(igPkg, emptyList(), rules))
        assertNull(ScreenClassifier.classify(igPkg, listOf(ObservedNodeId("$igPkg:id/clips_tab", true)), emptyList()))
    }
}
