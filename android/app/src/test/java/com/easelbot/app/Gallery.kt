package com.easelbot.app

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*
import com.easelbot.app.link.*
import kotlinx.coroutines.*
import kotlinx.serialization.json.*
import com.easelbot.app.link.Role

import android.content.Context
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.core.app.ApplicationProvider
import com.github.takahirom.roborazzi.*
import org.junit.*
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.*
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34],qualifiers="w390dp-h844dp-mdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class Gallery {
    @get:Rule val rule=createComposeRule()
    @Test fun light() = record("light")
    @Test fun dark() = record("dark")
    @Test @Config(qualifiers="w320dp-h568dp-mdpi") fun small() = record("small")
    @Test fun largeText() = record("font2")
    @Test @Config(qualifiers="w844dp-h390dp-land-mdpi") fun landscape()=record("landscape",true)
    @Test @Config(qualifiers="w800dp-h1100dp-mdpi") fun tablet()=record("tablet",true)

    @OptIn(ExperimentalRoborazziApi::class)
    private fun record(profile: String, compact: Boolean=false) {
        if(profile=="font2") org.robolectric.RuntimeEnvironment.setFontScale(2f)
        val context=ApplicationProvider.getApplicationContext<Context>()
        val links=FakeLinks(context)
        val session=Session(FakeComputer(context,examples.first(),CoroutineScope(Dispatchers.IO)),Dispatchers.Unconfined)
        val list=(1..sampleCount).map { exampleBoard(it).board()!! }
        val library=Library(list,parse("""{"a":[{"id":"one","name":"Designer","job":"How things look"}]}""")!!.list("a"),Role.OWN,folders=folders)
        val room=Room(LinkState.Ready,library,models(sampleModels),"claude-code/sonnet")
        val status=mapOf(
            "connecting" to LinkState.Connecting,"sleep" to LinkState.Asleep,"off" to LinkState.Unreachable,
            "full" to LinkState.Full,"limit" to LinkState.LimitReached(1893456000000L),
            "wrong" to LinkState.WrongComputer,"revoked" to LinkState.NoAccess,"loading" to LinkState.Ready)
        val main=listOf("welcome","projects","working","question","permission","settings","computers","new","done")
        val more=listOf("sign","paste","scan","no-camera","no-computers","empty","no-matches","search",
            "waiting","failed","stopped","history","models","think","photo","viewer","watch","comment","plan",
            "offline","retry","no-access-role","sign-out","remove","missing",
            "update","update-settings","link-used","link-incomplete","ask","bring","selected-answer","picture-error","thinking")+status.keys
        val home=listOf("Agents","Wall","Timeline","Board","Calendar","Garden","layout","manage","requests","single-request")
        val project=listOf("Result","Canvas","Story","Map","Files","project-time","views","document","output","team","detail","long-job","long-project")
        val scenes=if(System.getProperty("gallery")=="quick") main else main+home+project+more+"drawing"
        var page by mutableStateOf("")
        rule.setContent {
            val density=LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density,if(profile=="font2") 2f else 1f)) {
                Theme(profile=="dark") {
                    Box(Modifier.fillMaxSize().background(c.bg)) {
                        key(page) {
                            when(page) {
                                "" -> Unit
                                "welcome" -> Welcome({},{},{}, {})
                                "sign","paste" -> Entry(links,page,{},{})
                                "no-camera" -> Entry(links,"scan",{},{})
                                "scan" -> Column {
                                    Header("Scan QR code",{})
                                    Column(Modifier.widthIn(max=510.dp).align(Alignment.CenterHorizontally).verticalScroll(rememberScrollState()).padding(gutter)) {
                                        Box(Modifier.align(Alignment.CenterHorizontally).widthIn(max=(windowHeightDp-196).coerceAtLeast(160).dp).fillMaxWidth().aspectRatio(1f).background(Color.DarkGray,RoundedCornerShape(24.dp))) { ScanGuide() }
                                        Gap(16); Words("On your computer, open Share → My other devices → Connect a phone.",18,500)
                                    }
                                }
                                "computers","no-computers" -> Computers(if(page=="computers")examples else emptyList(),{},{},{},{})
                                "missing" -> Notice("Canvas unavailable","It may have moved or stopped being shared.",button="Projects")
                                "picture-error" -> Shot(session,samplePic(99),"Unavailable",Modifier.fillMaxWidth().aspectRatio(1.57f))
                                "link-used","link-incomplete" -> Entry(links,"paste",{},{},if(page=="link-used") "That link was already used. Ask for a new one." else "This link is incomplete. Ask for a new one.")
                                "sign-out","remove" -> Settings("Like my phone","sam@example.com",examples.first(),{},{},true,{},{},{},{},if(page=="sign-out") "Sign out" else "Remove computer")
                                "update" -> { Computers(examples,{},{},{},{}); UpdateSheet("1.0.3",{},{}) }
                                "update-settings" -> Settings("Like my phone","sam@example.com",examples.first(),{},{},true,{},{},{},{},update="1.0.3")
                                "settings" -> Settings("Like my phone","sam@example.com",examples.first(),{},{},true,{},{},{},{})
                                "projects","empty","no-matches","search" -> Projects(session,if(page=="empty") Library(role=Role.OWN) else library,
                                    {},{},{},when(page) { "no-matches" -> "orchard"; "search" -> "market"; else -> null })
                                in home -> Projects(session,if(page=="single-request") library.copy(boards=list.filterNot { it==list[2] }) else library,
                                    {},{},{},initial=page)
                                "offline" -> Connection(Room(LinkState.Ready,problem=java.io.IOException().explain()),{},{})
                                "retry" -> Connection(Room(LinkState.Ready,problem="Something went wrong. Please try again."),{},{})
                                in status -> Connection(Room(status.getValue(page)),{},{})
                                else -> {
                                    val board=when(page) {
                                        "new" -> null
                                        "long-job" -> longJob(90)
                                        "long-project" -> longJob(20,9)
                                        "document" -> list[6]
                                        "output" -> list[7]
                                        "team","Canvas","Story","Map","Files","project-time" -> list[8]
                                        "question","waiting","selected-answer","no-access-role" -> list[1]
                                        "thinking" -> list.first().copy(line="Thinking it through",shot=null,
                                            turns=listOf(list.first().turns.first().copy(reply="",steps=emptyList(),frames=emptyList())))
                                        "permission" -> list[2]
                                        "done","models","think","photo","history" -> list[3]
                                        "failed" -> list[4]
                                        "stopped" -> list.first().copy(status="stopped")
                                        else -> list.first()
                                    }
                                    val role=when(page) { "watch","no-access-role" -> Role.WATCH; "comment" -> Role.COMMENT; "bring" -> Role.BRING; "ask" -> Role.ASK; else -> Role.OWN }
                                    CanvasPage(session,room.copy(library=library.copy(role=role)),board,{},{},
                                        when(page) {
                                            "question","permission","selected-answer" -> "answer"
                                            "project-time" -> "Timeline"
                                            "long-job","long-project" -> "Canvas"
                                            "document","output" -> "Result"
                                            "drawing" -> "viewer"
                                            "detail" -> "Files"
                                            else -> page
                                        },page=="plan")
                                }
                            }
                        }
                    }
                }
            }
        }
        val dir=File("../shots/$profile").apply { mkdirs() }
        scenes.forEach { name ->
            rule.runOnIdle { page=name }
            rule.waitForIdle()
            if(name=="history") rule.onNodeWithTag("conversation").performScrollToIndex(2)
            if(name=="plan") rule.onAllNodesWithText("Improved the home page")[0].performScrollTo()
            if(name=="detail") rule.onNodeWithText("Home page").performClick()
            if(name=="drawing") {
                rule.onNodeWithContentDescription("Draw to change").performClick()
                rule.waitForIdle()
                rule.onNodeWithContentDescription("Circle the part to change").performTouchInput {
                    down(center)
                    for(i in 0..32) {
                        val angle=2*i*Math.PI/32
                        moveTo(center+androidx.compose.ui.geometry.Offset((width*.18*(1-Math.cos(angle))).toFloat(),(height*.18*Math.sin(angle)).toFloat()))
                    }
                    up()
                }
            }
            if(name=="selected-answer") {
                rule.onNodeWithText("Lake loop").performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
                rule.onNodeWithText("Send answer").assertIsEnabled()
            }
            rule.mainClock.advanceTimeBy(650)
            rule.waitForIdle()
            rule.onAllNodesWithTag("decoding",useUnmergedTree=true).assertCountEquals(0)
            captureScreenRoboImage(File(dir,"$name.png"))
        }
        if(profile=="font2") org.robolectric.RuntimeEnvironment.setFontScale(1f)
    }
}
