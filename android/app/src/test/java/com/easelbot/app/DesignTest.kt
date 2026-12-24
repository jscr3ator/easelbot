package com.easelbot.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.core.app.ApplicationProvider
import com.easelbot.app.link.*
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import org.junit.*
import org.junit.Assert.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.*

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="w390dp-h844dp-mdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class DesignTest {
    @get:Rule val rule=createComposeRule()
    private val context get()=ApplicationProvider.getApplicationContext<Context>()
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.IO)
    private val session by lazy { Session(FakeComputer(context,examples.first(),scope),Dispatchers.Unconfined) }
    @After fun close()=scope.cancel()

    @Test fun helpersBelongOnlyToTheirProject() {
        val state=buildJsonObject { put("boards",JsonArray((1..sampleCount).map { exampleBoard(it) })) }
        val library=snapshot(state,Role.OWN)
        assertEquals(9,library.projects.size)
        assertEquals(13,library.boards.size)
        assertEquals(5,library.team(library.projects.single { it.id==sampleId(9) }).size)
        val next=library.news(buildJsonObject { put("type","board"); put("board",exampleBoard(11)) })
        assertFalse(next.projects.any { it.id==sampleId(11) })
        assertTrue(next.projects.first { it.id==sampleId(7) }.paper!!.text.contains("kingfisher"))
        assertTrue(next.projects.first { it.id==sampleId(8) }.paper!!.ran)
    }
    @Test fun plainSteps() {
        assertEquals("Tried out “lantern”",action("python3 lantern.py"))
        assertEquals("Checked that everything works",action("npm run test"))
        assertTrue(action("sudo rm -r old").contains("Deleted files"))
        assertEquals("the home page",fileName("/work/index.html"))
        val steps=(1..4).map { parse("""{"kind":"page","url":"https://site$it.test/"}""")!!.step() }+
            (1..3).map { Step("Improved a page","file",path="$it.html") }
        assertEquals("Looked at 4 sites, changed 3 files",summaryOf(steps))
        assertEquals("**Ready**","Now: Building\n**Ready**\nAnswer: yes".replyText())
        assertNull(parse("""{"kind":"run","command":"cat secrets","out":"private"}""")!!.step().paper)
    }
    @Test fun circleTravelsWithTheMessage()=runBlocking {
        val page=Bitmap.createBitmap(300,200,Bitmap.Config.ARGB_8888).apply { eraseColor(android.graphics.Color.WHITE) }
        val ink=markPage(page,listOf(listOf(Offset(20f,20f),Offset(120f,20f),Offset(80f,90f),Offset(20f,20f))),6f)
        val sent=BitmapFactory.decodeByteArray(ink.bytes,0,ink.bytes.size)
        assertEquals(300,sent.width)
        assertTrue(android.graphics.Color.green(sent.getPixel(65,20))<140)
        assertTrue(ink.crop.width in 1..200)
        val attachment=session.attach(ink.bytes,ink.about,ink.crop)
        val body=Draft("Move it",attachment.upload,about=attachment.about).body(false,true)
        assertEquals(attachment.upload,body.list("attached").single().s("upload"))
        assertTrue(body.s("about").contains("marked in red"))
        assertEquals(300,session.image(attachment.shot,300).width)
    }
    @Test fun pageIsLocalOnly() {
        rule.runOnUiThread {
            val web=lockedView(context) { fail("unexpected callback") }
            with(web.settings) {
                assertTrue(javaScriptEnabled)
                assertTrue(blockNetworkLoads)
                assertFalse(allowFileAccess)
                assertFalse(allowContentAccess)
                assertFalse(domStorageEnabled)
                assertFalse(databaseEnabled)
                assertFalse(javaScriptCanOpenWindowsAutomatically)
                assertFalse(allowUniversalAccessFromFileURLs)
                assertFalse(allowFileAccessFromFileURLs)
            }
            assertFalse(web.webChromeClient!!.onCreateWindow(web,false,true,android.os.Message.obtain()))
            assertTrue(sealedPage("<script></script>").contains("form-action 'none'"))
            web.destroy()
        }
    }
    @Test fun commandsNeedReviewAndDismissalNeverApproves() {
        val ask=parse("""{"kind":"permission","action":"shell","id":"unique","resources":["echo hello"]}""")!!
        val board=exampleBoard(1).board()!!
        rule.setContent { Theme(false) { Review(session,board,ask) {} } }
        rule.onNodeWithText("Allow once").assertIsNotEnabled()
        rule.onNodeWithText("Don’t allow").assertIsDisplayed()
        rule.onNodeWithText("Review details").performClick()
        rule.onNodeWithText("echo hello").assertIsDisplayed()
        rule.onNodeWithText("Allow once").assertIsEnabled()
        rule.onNodeWithText("Hide details").performClick()
        rule.onNodeWithText("Allow once").assertIsNotEnabled()
    }
    @Test fun onlyCommentingIsAvailableAfterLosingEditAccess() {
        val board=exampleBoard(1).board()!!
        var role by mutableStateOf(Role.OWN)
        rule.setContent { Theme(false) {
            CanvasPage(session,Room(library=Library(listOf(board),role=role)),board,{},{})
        } }
        rule.onNodeWithContentDescription("Stop work").assertExists()
        rule.runOnIdle { role=Role.COMMENT }
        for(label in listOf("Stop work","Send request","Draw to change","Add a photo"))
            rule.onNodeWithContentDescription(label).assertDoesNotExist()
        rule.onNodeWithContentDescription("Post comment").assertExists()
        rule.runOnIdle { role=Role.WATCH }
        rule.onNode(hasSetTextAction()).assertDoesNotExist()
        rule.onNodeWithContentDescription("Post comment").assertDoesNotExist()
    }
    @Test fun reusingTheSamePictureSlotAcrossComputersRestartsLoading() {
        var current by mutableStateOf(session)
        var id by mutableStateOf(samplePic(1))
        rule.setContent { Theme(false) { Shot(current,id,"Loaded",androidx.compose.ui.Modifier) } }
        rule.onNodeWithContentDescription("Loaded").assertExists()
        rule.runOnIdle { current=Session(FakeComputer(context,examples.last(),scope),Dispatchers.Unconfined) }
        rule.onNodeWithContentDescription("Loaded").assertExists()
        rule.runOnIdle { id=samplePic(2) }
        rule.onNodeWithContentDescription("Loaded").assertExists()
        rule.onNodeWithTag("decoding",useUnmergedTree=true).assertDoesNotExist()
    }
    @Test fun draftsFollowTheProject() {
        val a=exampleBoard(4).board()!!
        val b=exampleBoard(5).board()!!
        val room=Room(library=Library(listOf(a,b),role=Role.OWN))
        var current by mutableStateOf(a)
        rule.setContent { Theme(false) { key(current.id) { CanvasPage(session,room,current,{},{}) } } }
        rule.onNode(hasSetTextAction()).performTextInput("More yellow")
        rule.runOnIdle { current=b }
        rule.onNodeWithText("More yellow").assertDoesNotExist()
        rule.runOnIdle { current=a }
        rule.onNodeWithText("More yellow").assertExists()
    }
    @Test fun longChatComposesOnlyVisibleTurnsAndHoldsItsPlace() {
        val b=exampleBoard(4).board()!!
        val turns=(0 until 300).map { b.latest!!.copy(id="t$it",prompt="Revision $it") }
        var board by mutableStateOf(b.copy(turns=turns))
        rule.setContent { Theme(false) { Chat(session,Library(listOf(board)),board,{},{},false,{}) } }
        fun visible()=rule.onAllNodes(hasText("Revision ",substring=true)).fetchSemanticsNodes().size
        assertTrue(visible() in 1..6)
        rule.onNodeWithTag("conversation").performScrollToIndex(150)
        rule.onNodeWithText("Revision 149").assertExists()
        rule.runOnIdle { board=board.copy(turns=turns.dropLast(1)+turns.last().copy(reply="Still writing")) }
        rule.onNodeWithText("Revision 149").assertExists()
        assertTrue(visible() in 1..6)
    }
}
