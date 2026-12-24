package com.easelbot.app

import android.content.Context
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.core.app.ApplicationProvider
import com.easelbot.app.link.Role
import kotlinx.coroutines.*
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.*

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="w390dp-h844dp-mdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WorkspaceTest {
    @get:Rule val rule=createComposeRule()
    private val scope=CoroutineScope(Dispatchers.IO)
    private val context get()=ApplicationProvider.getApplicationContext<Context>()
    private val session by lazy { Session(FakeComputer(context,examples.first(),scope),Dispatchers.Unconfined) }
    private val library=Library((1..sampleCount).map { exampleBoard(it).board()!! },role=Role.OWN)
    @After fun close()=scope.cancel()

    @Test fun requestsOpenAListBeforeAnAnswer() {
        rule.setContent { Theme(false) { Projects(session,library,{},{},{}) } }
        rule.onNodeWithText("View 2").performClick()
        rule.onNodeWithText("Needs you").assertIsDisplayed()
        rule.onNodeWithText("Which trail should we feature?").performClick()
        rule.onNodeWithText("Lake loop").assertIsDisplayed()
        rule.onNodeWithText("Send answer").assertIsNotEnabled()
    }
    @Test fun timelineHasNoRequestBar() {
        rule.setContent { Theme(false) { Projects(session,library,{},{},{},initial="Timeline") } }
        rule.onNodeWithText("View 2").assertDoesNotExist()
        rule.onAllNodesWithText("Designer · Saturday market").assertCountEquals(1)
    }
    @Test fun helpersStayWithTheirRequest() {
        val b=library.boards[8]
        val shots=library.history(listOf(b)).filter { it.shot!=null }.groupBy { it.request }
        assertEquals(3,shots.size)
        assertEquals(5,shots.getValue(b.latest!!.id).map { it.shot }.distinct().size)
    }
    @Test fun editorStartsFocusedAndKeepsAnUnsentIdea() {
        rule.setContent { Theme(false) { CanvasPage(session,Room(library=library),null,{},{}) } }
        rule.onNodeWithContentDescription("Describe your idea…").assertIsFocused()
        rule.onNodeWithText("Website").performClick()
        rule.onNodeWithContentDescription("Send request").assertIsEnabled()
        rule.runOnIdle { assertTrue(session.drafts["new"]!!.value.text.contains("flower shop")) }
    }
    @Test fun pictureHasNoWidthSwitchAndComposerOpensOnTap() {
        rule.setContent { Theme(false) { CanvasPage(session,Room(library=library),library.boards[0],{},{},"Result") } }
        rule.onNodeWithText("Phone").assertDoesNotExist()
        rule.onNodeWithContentDescription("Saved page").assertIsDisplayed()
        rule.onNodeWithContentDescription("Add a photo").assertDoesNotExist()
        rule.onNodeWithText("Add a thought…").performClick()
        rule.onNodeWithContentDescription("Add a thought…").assertIsFocused().performTextInput("Try blue")
        rule.onNodeWithContentDescription("Send request").assertIsEnabled()
        rule.onNodeWithContentDescription("Stop work").assertIsEnabled()
    }

    @Test fun swipeFromChatOpensResult() {
        rule.setContent { Theme(false) { CanvasPage(session,Room(library=library),library.boards[0],{},{},"Chat") } }
        rule.onNodeWithTag("project-views").performTouchInput { swipeLeft() }
        rule.onNodeWithText("Result").assertIsSelected()
        rule.onNodeWithContentDescription("Saved page").assertIsDisplayed()
    }

    @Test fun canvasPansAndTappingAPictureOpensIt() {
        val b=library.boards[8]
        var opened:String?=null
        rule.setContent { Theme(false) { Spread(session,b,library) { opened=it } } }
        val title=rule.onNodeWithText("Try a few colours")
        val before=title.fetchSemanticsNode().boundsInRoot
        rule.onNodeWithTag("spread").performTouchInput {
            swipe(center,center+androidx.compose.ui.geometry.Offset(-45f,40f),500)
        }
        val after=title.fetchSemanticsNode().boundsInRoot
        assertTrue(after.left<before.left && after.top>before.top)
        rule.onNodeWithContentDescription("I enlarged the headline for phones.").performClick()
        assertEquals(samplePic(14),opened)
        rule.onNodeWithTag("spread").performTouchInput {
            val span=androidx.compose.ui.geometry.Offset(50f,0f)
            down(0,center-span)
            down(1,center+span)
            for(i in 1..10) {
                val delta=span*(1f+i*.025f)
                updatePointerTo(0,center-delta)
                updatePointerTo(1,center+delta)
                move()
            }
            up(0)
            up(1)
        }
        val zoomed=title.fetchSemanticsNode().boundsInRoot
        assertTrue("Before $after, after pinch $zoomed",zoomed.width>after.width)
    }

    /** A real job had about ninety steps. Every one became a card, and the canvas shrank to a strip nobody could read. */
    @Test fun aLongJobStaysReadableAndKeepsTheResult() {
        val b=longJob(90)
        val lib=library.copy(boards=listOf(b))
        val all=lib.history(listOf(b)).filter { it.shot!=null || it.step?.paper!=null }
        val once=all.asReversed().distinctBy { it.shot ?: it.step }.asReversed()
        val kept=chapter(once)
        assertEquals(7,kept.shown.size)
        assertEquals(once.size-7,kept.more)
        assertEquals(samplePic(9),kept.shown.last().shot)
        assertEquals(0,chapter(all.take(4)).more)
        var story=0
        rule.setContent { Theme(false) { Spread(session,b,lib,{ story++ }) {} } }
        rule.waitForIdle()
        val title=rule.onNodeWithText("Make an F1 leaderboard").assertIsDisplayed().fetchSemanticsNode().boundsInRoot
        assertTrue("The title is ${title.width} wide",title.width>120)
        rule.onNodeWithText("+${kept.more} more steps").assertIsDisplayed().performClick()
        assertEquals(1,story)
    }

    @Test fun aLongProjectOpensOnTheNewestWork() {
        val b=longJob(12,9)
        rule.setContent { Theme(false) { Spread(session,b,library.copy(boards=listOf(b))) {} } }
        rule.waitForIdle()
        rule.onNodeWithText("Change number 8").assertIsDisplayed()
    }
}
