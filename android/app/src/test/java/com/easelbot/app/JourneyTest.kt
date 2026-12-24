package com.easelbot.app

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.*
import androidx.compose.ui.semantics.SemanticsActions

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class JourneyTest {
    @get:Rule val rule=createAndroidComposeRule<MainActivity>()
    private fun find(text: String): SemanticsNodeInteraction {
        try {
            rule.waitUntil(7000) {
                rule.mainClock.advanceTimeBy(64)
                rule.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty()
            }
        } catch(e: ComposeTimeoutException) {
            throw AssertionError("Missing $text " + rule.onAllNodes(hasText("",substring=true) or hasClickAction()).printToString(),e)
        }
        return rule.onAllNodesWithText(text).onFirst()
    }
    private fun start() {
        find("Try demo").performClick()
        find("Studio desktop").performClick()
        find("Projects").assertIsDisplayed()
    }
    @Test fun reviewIsExplicit() {
        start()
        find("Read a file?").performClick()

        find("Allow once").assertIsEnabled()
        rule.onNodeWithContentDescription("Close").performSemanticsAction(SemanticsActions.OnClick)
        find("Read a file?").performClick()
        find("Don’t allow").performSemanticsAction(SemanticsActions.OnClick)
        rule.waitUntil(4000) { rule.onAllNodesWithText("Read a file?").fetchSemanticsNodes().isEmpty() }
    }
    @Test fun makeAndStop() {
        start()
        find("What should we make?").performClick()
        rule.onNodeWithContentDescription("Describe your idea…").performTextInput("Spring fair")
        rule.onNodeWithContentDescription("Send request").performClick()
        find("Working")
        rule.onNodeWithContentDescription("Stop work").performClick()
        find("Stopped").assertIsDisplayed()
    }
    @Test fun watchingHasNoEditor() {
        find("Try demo").performClick()
        find("Jo’s laptop").performClick()
        find("Saturday market").performClick()
        find("You can watch this canvas.").assertIsDisplayed()
        rule.onNodeWithContentDescription("Stop work").assertDoesNotExist()
        rule.onNodeWithContentDescription("Send request").assertDoesNotExist()
    }
}
