package com.easelbot.app

import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.core.view.descendants
import org.junit.Rule

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.net.URI

class SceneTest {
    private val id = "abcdef0123456789"
    private val helper = "0123456789abcdef"
    private val shot = id + helper

    @Test fun keepsGrowthFacesAndCurrentActivityWithoutWorkContents() {
        val boards = sceneBoards("""[
          {"id":"$id","title":"<img src=x>","dir":"secret","status":"working","updated":12,
           "asks":[{"title":"Which street?","answer":"secret"}],
           "turns":[{"gone":true},{"undone":true},{"at":123,"text":"secret","trail":[{"out":"secret"}]},
             {"at":456,"by":{"id":"easelbot"},"who":{"id":"builder","look":81,"name":"Finn","prompt":"secret"},
              "trail":[{"id":"c","kind":"page","url":"http://localhost:5000/secret","shot":"$shot",
                "command":"secret","text":"secret","out":"${"secret".repeat(20000)}"}]}],
           "frames":[{"shot":"secret"},{"shot":"$shot","past":["secret"]}],
           "live":{"line":"Checking the page","steps":[{"card":"c","code":"secret"}]},
           "team":[{"id":"h1","board":"$helper","at":125,"name":"Lee","state":"run","task":"secret"}]},
          {"id":"$helper","helps":"$id","title":"${"Long".repeat(500)}","status":"working"}
        ]""")
        assertFalse(boards.toString().contains("secret"))
        assertEquals(2, boards.size)
        val main = boards.first().jsonObject
        assertEquals("<img src=x>", main.s("title"))
        assertEquals(helper, main.list("team").single().s("board"))
        assertEquals(id, boards.last().jsonObject.s("helps"))
        assertTrue(boards.last().jsonObject.s("title").length <= 120)
        assertEquals(2, main.getValue("frames").jsonArray.size)
        assertEquals(shot, main.getValue("frames").jsonArray.last().jsonObject.image())
        val turns = main.list("turns")
        assertEquals(2, turns.size)
        assertEquals(123, turns.last()["at"]?.jsonPrimitive?.int)
        assertEquals("Finn", turns.last().obj("who").s("name"))
        val trail = turns.last().list("trail")
        assertEquals(2, trail.size)
        assertEquals("page", trail.first().s("kind"))
        assertEquals(shot, trail.first().image())
        assertEquals(main.obj("live").list("steps").single().s("card"), trail.first().s("id"))
    }

    @Test fun handlesEmptyMalformedLargeAndDuplicateInput() {
        for (raw in listOf("[]", "bad", "{}", "[null,5]", """[{"id":"$id","archived":true},{"id":"bad"}]"""))
            assertTrue(sceneBoards(raw).isEmpty())
        val many = (0..159).joinToString(",") { """{"id":"${it.toString(16).padStart(16,'0')}"}""" }
        assertEquals(160, sceneBoards("[$many,$many]").size)
    }

    @Test fun acceptsOnlyProtocolMessagesForKnownBoards() {
        val ids = setOf(id, "BAD")
        for (event in listOf("ready","failed")) assertEquals(event, sceneMessage(event, ids))
        assertEquals(id, sceneMessage("open:$id", ids))
        for (bad in listOf(null, "", id, " ready", "ready:1", "failed ", "open:BAD", "open:$helper",
            "open:$id\n", "open:$id?", "open:${id.uppercase()}", "open:%61$id", "open:javascript:alert(1)"))
            assertNull(sceneMessage(bad, ids))
    }

    @Test fun blocksUnknownPathsNavigationAndDisguisedOrigins() {
        val png = "shots/$shot.png"
        assertEquals(png, sceneRequest("$sceneOrigin/$png", "GET", false))
        for (bad in listOf("file:///scene.js", "content://app/scene.js", "data:,", "javascript:void(0)",
            "http://scene.easelbot.invalid/scene.js", "$sceneOrigin.evil/scene.js", "$sceneOrigin@evil/scene.js",
            "$sceneOrigin:443/scene.js", "$sceneOrigin/../scene.js", "$sceneOrigin/%2e%2e/scene.js",
            "$sceneOrigin/scene.js?x", "$sceneOrigin/scene.js#x", "$sceneOrigin/scene.html",
            "$sceneOrigin/other.js", "$sceneOrigin//scene.js", "$sceneOrigin/shots/$id.png",
            "$sceneOrigin/shots/${shot.uppercase()}.png", "$sceneOrigin/$png/..", "$sceneOrigin/api/state"))
            assertNull(bad, sceneRequest(bad, "GET", false))
        assertNull(sceneRequest("$sceneOrigin/scene.html", "POST", true))
        assertNull(sceneRequest("$sceneOrigin/scene.js", "GET", true))
        assertNull(sceneRequest("$sceneOrigin/$png", "GET", true))
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SceneAssetsTest {
    @Test fun actualPackagedAssetsMatchTheEntireModuleGraph() {
        val context = RuntimeEnvironment.getApplication()
        val found = mutableSetOf<String>()
        val imports = Regex("""(?:from\s*|import\s*\(?\s*|src=|href=|url\()["']?([./\w-]+\.(?:js|css|ttf))["') ]""")
        fun visit(path: String) {
            if (!found.add(path)) return
            assertEquals(path, sceneRequest("$sceneOrigin/$path", "GET", path == "scene.html"))
            if (path == "instrument.ttf") {
                context.sceneFont().use { assertTrue(it.read() >= 0) }
                return
            }
            val text = context.assets.open(path).bufferedReader().use { it.readText() }
            if (path == "scene.html") {
                assertTrue(text.contains("default-src 'none'"))
                assertFalse(text.contains("unsafe-"))
            }
            for (match in imports.findAll(text)) visit(URI(path).resolve(match.groupValues[1]).toString())
        }
        visit("scene.html")
        assertEquals(sceneFiles, found)
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w390dp-h700dp-xhdpi")
@org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.NATIVE)
class SceneHostTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test fun loadsPrivatePageAndReplacesDeadRenderer() {
        compose.setContent { Scene("garden", "[]", false, Modifier.fillMaxSize(), {}) }
        fun web() = (compose.activity.window.decorView as ViewGroup).descendants.filterIsInstance<WebView>().single()
        // Robolectric can attach the Compose root with a hidden, zero-size window.
        fun showWindow() = compose.runOnIdle {
            val decor = compose.activity.window.decorView
            fun exact(px: Int) = android.view.View.MeasureSpec.makeMeasureSpec(px, android.view.View.MeasureSpec.EXACTLY)
            decor.measure(exact(780), exact(1400))
            decor.layout(0, 0, 780, 1400)
            web().onVisibilityAggregated(true)
        }
        showWindow()
        val first = compose.runOnIdle {
            web().also {
                assertEquals("attached=${it.isAttachedToWindow} shown=${it.isShown} window=${it.windowVisibility} size=${it.width}x${it.height}", "$sceneOrigin/scene.html", it.url)
                assertTrue(it.settings.blockNetworkLoads)
                assertFalse(it.settings.allowFileAccess)
                assertFalse(it.settings.allowContentAccess)
                assertFalse(it.settings.supportZoom())
                assertTrue(it.webViewClient.onRenderProcessGone(it, object : android.webkit.RenderProcessGoneDetail() {
                    override fun didCrash() = false
                    override fun rendererPriorityAtExit() = 0
                }))
            }
        }
        showWindow()
        compose.runOnIdle {
            assertNotSame(first, web())
            assertEquals("$sceneOrigin/scene.html", web().url)
        }
    }
}
