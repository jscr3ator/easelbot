package com.easelbot.app

import android.annotation.SuppressLint
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Color
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.webkit.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.MotionDurationScale
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

internal const val sceneOrigin = "https://scene.easelbot.invalid"
private const val home = "$sceneOrigin/scene.html"
internal val sceneFiles = setOf(
    "scene.html", "scene.css", "scene.js", "views/garden.js", "views/office.js",
    "views/scene.js", "views/props.js", "views/all.js", "views.js", "now.js",
    "plain.js", "kit.js", "face.js", "instrument.ttf"
)
private val shotPath = Regex("""shots/([a-f0-9]{32})\.png""")

// Compare the entire encoded URL. Never turn an arbitrary URL into an asset path.
internal fun sceneRequest(url: String, method: String, main: Boolean): String? {
    if (method != "GET" || !url.startsWith("$sceneOrigin/")) return null
    val path = url.substring(sceneOrigin.length + 1)
    if (main != (path == "scene.html")) return null
    return path.takeIf { it in sceneFiles || shotPath.matches(it) }
}

internal fun sceneMessage(raw: String?, ids: Set<String>): String? = when (raw) {
    "ready", "failed" -> raw
    else -> raw?.takeIf { it.length == 21 && it.startsWith("open:") }
        ?.substring(5)?.boardId()?.takeIf { it in ids }
}

private fun Obj.number(key: String) = (get(key) as? JsonPrimitive)?.longOrNull ?: 0L
private fun JsonObjectBuilder.actor(source: Obj) {
    val who = source.obj("who")
    if (who.isNotEmpty()) putJsonObject("who") {
        put("id", who.s("id").take(64))
        put("name", who.s("name").take(80).ifBlank { "Agent" })
        val look = (who["look"] as? JsonPrimitive)?.intOrNull
        if (look != null && look >= 0) put("look", look)
    }
}

private fun JsonObjectBuilder.card(c: Obj) {
    put("id", "current")
    put("kind", c.s("kind").take(16))
    // isSite only needs to distinguish a local preview. Never forward a URL.
    if (c.s("kind") == "page") {
        val host = runCatching { java.net.URI(c.s("url")).host }.getOrNull()
        if (host in listOf("localhost", "0.0.0.0", "[::1]") || host?.startsWith("127.") == true)
            put("url", "http://localhost/")
    }
    c.image()?.let { put("shot", it) }
    c.list("seen").lastOrNull()?.image()?.let { putJsonArray("seen") { addJsonObject { put("shot", it) } } }
}

private fun slimBoard(b: Obj): Obj = buildJsonObject {
    put("id", b.s("id"))
    put("title", b.s("title").take(120))
    b.s("helps").boardId()?.let { put("helps", it) }
    put("status", b.s("status").take(16))
    put("updated", b.number("updated"))
    put("created", b.number("created"))
    b.list("asks").firstOrNull()?.let { ask ->
        putJsonArray("asks") { addJsonObject { put("title", ask.s("title").take(160).plain()) } }
    }
    putJsonArray("team") {
        for (h in b.list("team")) {
            if (h.s("state") == "left" || h.s("id").isBlank()) continue
            addJsonObject {
                put("id", h.s("id").take(64))
                h.s("board").boardId()?.let { put("board", it) }
                put("state", h.s("state").take(16))
                put("name", h.s("name").take(80))
                put("at", h.number("at"))
                put("when", h.number("when"))
                actor(h)
            }
        }
    }
    val turns = b.list("turns").filterNot { it.flag("gone") || it.flag("undone") }
    val live = b.obj("live")
    val step = live.list("steps").lastOrNull()?.s("card")
    val current = if (step.isNullOrBlank()) null else turns.asReversed().asSequence()
        .flatMap { it.list("trail") }.firstOrNull { it.s("id") == step }
    if (live.isNotEmpty()) putJsonObject("live") {
        put("line", live.s("line").take(160).plain())
        if (current != null) putJsonArray("steps") { addJsonObject { put("card", "current") } }
    }

    // Growth uses counts only and saturates exponentially. Keep empty slots
    // up to full growth, the latest face, and the last user request time.
    val frames = b.list("frames")
    putJsonArray("frames") {
        repeat((frames.size - 1).coerceIn(0, 23)) { add(JsonNull) }
        frames.lastOrNull()?.let { frame ->
            addJsonObject { (frame.image() ?: frame.s("id").picture())?.let { put("shot", it) } }
        }
    }
    putJsonArray("turns") {
        repeat((turns.size - 1).coerceIn(0, 47)) { addJsonObject {} }
        turns.lastOrNull()?.let { last ->
            addJsonObject {
                actor(last)
                put("at", turns.lastOrNull { it.obj("by").s("id") != "easelbot" }?.number("at") ?: 0L)
                putJsonArray("trail") {
                    val steps = turns.sumOf { (it["trail"] as? JsonArray)?.size ?: 0 }.coerceAtMost(140)
                    if (current != null) addJsonObject { card(current) }
                    repeat(if (current == null) steps else steps - 1) { addJsonObject {} }
                }
            }
        }
    }
}

internal fun sceneBoards(state: String): JsonArray = try {
    val boards = Json.parseToJsonElement(state) as? JsonArray
    JsonArray(boards.orEmpty().filterIsInstance<Obj>()
        .filter { it.s("id").boardId() != null && !it.flag("archived") }
        .distinctBy { it.s("id") }.map(::slimBoard))
} catch (_: IllegalArgumentException) {
    JsonArray(emptyList())
} catch (_: StackOverflowError) {
    JsonArray(emptyList())
}

// openRawResource also streams file-backed resources outside res/raw. Reuse
// the actual font file used by Compose instead of packaging another copy.
@SuppressLint("ResourceType")
internal fun Context.sceneFont() = resources.openRawResource(R.font.instrument)

private class SceneWeb(context: Context) : WebView(context) {
    var failed: (Boolean) -> Unit = {}
    private var port: WebMessagePort? = null
    private var ready = false
    private var active = false
    private var enabledByHost = false
    private var showing = false
    private var disposed = false
    private var rendererGone = false
    private var content: String? = null
    private var sent: String? = null
    private var ids = emptySet<String>()
    private var open: (String) -> Unit = {}
    private val requests = SupervisorJob()
    @Volatile private var picture: (suspend (String) -> ByteArray?)? = null

    private fun intercept(request: WebResourceRequest): WebResourceResponse {
        val path = sceneRequest(request.url.toString(), request.method, request.isForMainFrame)
        fun denied() = WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", emptyMap(), null)
        if (path == null) return denied()
        val type = when (path.substringAfterLast('.')) {
            "html" -> "text/html"
            "js" -> "text/javascript"
            "css" -> "text/css"
            "ttf" -> "font/ttf"
            else -> "image/png"
        }
        val stream = try {
            when (type) {
                "image/png" -> {
                    val id = shotPath.matchEntire(path)!!.groupValues[1]
                    val load = picture ?: return denied()
                    // WebView invokes the interceptor on a worker thread.
                    val bytes = runBlocking(requests) { withTimeoutOrNull(12_000) { load(id) } }
                    bytes?.inputStream() ?: return denied()
                }
                "font/ttf" -> context.sceneFont()
                else -> context.assets.open(path)
            }
        } catch (_: Exception) { return denied() }
        return WebResourceResponse(type, if (type.startsWith("text/")) "UTF-8" else null,
            200, "OK", mapOf("Cache-Control" to "no-store", "X-Content-Type-Options" to "nosniff",
                "X-Frame-Options" to "DENY"), stream)
    }

    // Transfer the other end exactly once, to our top-level HTTPS document only.
    private fun connect() {
        val pair = createWebMessageChannel()
        port = pair[0]
        pair[0].setWebMessageCallback(object : WebMessagePort.WebMessageCallback() {
            override fun onMessage(port: WebMessagePort, message: WebMessage) {
                if (disposed || rendererGone || port != this@SceneWeb.port) return
                when (val event = sceneMessage(message.data, ids)) {
                    "ready" -> { ready = true; sync() }
                    "failed" -> failed(false)
                    null -> Unit
                    else -> if (active && ready) open(event)
                }
            }
        })
        postWebMessage(WebMessage("scene", arrayOf(pair[1])), sceneOrigin.toUri())
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configure() {
        setBackgroundColor(Color.TRANSPARENT)
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false
        overScrollMode = View.OVER_SCROLL_NEVER
        setOnLongClickListener { true }
        setDownloadListener { _, _, _, _, _ -> }
        settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setGeolocationEnabled(false)
            setSupportMultipleWindows(true) // onCreateWindow rejects target=_blank as well
            javaScriptCanOpenWindowsAutomatically = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_NO_CACHE
        }
        webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) = request.deny()
            override fun onCreateWindow(view: WebView, dialog: Boolean, gesture: Boolean, result: android.os.Message) = false
        }
        webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = intercept(request)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
            override fun onPageFinished(view: WebView, url: String) {
                if (!disposed && !rendererGone && url == home && view.url == home && port == null) connect()
            }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                rendererGone = true
                if (!disposed) failed(true)
                return true
            }
        }
    }

    init { configure() }

    var inPage = false
    private var downX = 0f
    private var downY = 0f
    private var decided = false
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = event.x; downY = event.y; decided = !inPage
                parent?.requestDisallowInterceptTouchEvent(true)
            }
            MotionEvent.ACTION_POINTER_DOWN -> decided = true
            // In a scrolling page an up or down drag scrolls the page. Sideways drags and pinches stay here.
            MotionEvent.ACTION_MOVE -> if (!decided) {
                val dx = kotlin.math.abs(event.x - downX); val dy = kotlin.math.abs(event.y - downY)
                if (maxOf(dx, dy) > ViewConfiguration.get(context).scaledTouchSlop) {
                    decided = true
                    if (dy > dx) parent?.requestDisallowInterceptTouchEvent(false)
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> parent?.requestDisallowInterceptTouchEvent(false)
        }
        return super.dispatchTouchEvent(event)
    }

    private fun sync() {
        if (!ready || rendererGone || disposed) return
        val value = if (active) content ?: return else """{"active":false}"""
        if (sent == value) return
        port?.postMessage(WebMessage(value))
        sent = value
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        showing = isShown && windowVisibility == View.VISIBLE
        refresh()
    }

    override fun onDetachedFromWindow() {
        showing = false
        refresh()
        super.onDetachedFromWindow()
    }

    override fun onVisibilityAggregated(isVisible: Boolean) {
        super.onVisibilityAggregated(isVisible)
        showing = isVisible
        refresh()
    }

    private var started = false
    private fun refresh() {
        if (disposed || rendererGone) return
        val enabled = enabledByHost && showing
        if (enabled != active) {
            active = enabled
            if (active && !started) {
                started = true
                loadUrl(home)
            } else if (active) onResume()
            sync()
            if (!active) onPause()
        } else sync()
    }

    fun display(enabled: Boolean, data: String?, allowed: Set<String>, zoom: Int,
                onOpen: (String) -> Unit, load: (suspend (String) -> ByteArray?)?) {
        if (rendererGone || disposed) return
        open = onOpen
        picture = load
        ids = allowed
        content = data
        if (settings.textZoom != zoom) settings.textZoom = zoom
        enabledByHost = enabled
        refresh()
    }

    fun release() {
        disposed = true
        requests.cancel()
        picture = null
        if (!rendererGone) {
            port?.close()
            stopLoading()
        }
        (parent as? ViewGroup)?.removeView(this)
        destroy()
    }
}

@Composable
fun Scene(kind: String, state: String, dark: Boolean, modifier: Modifier = Modifier,
          onOpen: (boardId: String) -> Unit, picture: (suspend (id: String) -> ByteArray?)? = null) {
    require(kind == "garden" || kind == "office")
    val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
    var visible by remember { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf(false) }
    val active = visible && lifecycle == Lifecycle.State.RESUMED
    val boards by produceState<JsonArray?>(null, state, active) {
        if (active) value = withContext(Dispatchers.Default) { sceneBoards(state) }
    }
    val allowed = remember(boards) { boards.orEmpty().mapTo(mutableSetOf()) { it.jsonObject.s("id") } }
    val scale = rememberCoroutineScope().coroutineContext[MotionDurationScale]
    val reduce = scale?.scaleFactor == 0f || !ValueAnimator.areAnimatorsEnabled()
    val content = remember(kind, dark, boards, reduce) {
        boards?.let {
            """{"active":true,"kind":"$kind","dark":$dark,"reduce":$reduce,"boards":$it}"""
        }
    }
    val zoom = (LocalDensity.current.fontScale * 100).toInt().coerceAtLeast(100)
    if (error) {
        Text("This scene couldn’t load.", modifier)
        return
    }
    key(attempt) {
        AndroidView(
            modifier = modifier.onGloballyPositioned { visible = !it.boundsInWindow().isEmpty },
            factory = { context ->
                SceneWeb(context).apply {
                    // Without a fixed size, Android lays the page out with no height at all.
                    layoutParams = android.view.ViewGroup.LayoutParams(-1, -1)
                    inPage = kind == "office"; failed = { killed ->
                    if (killed && attempt < 2) attempt++ else error = true
                } }
            },
            update = { it.display(active, content, allowed, zoom, onOpen, picture) },
            onRelease = { it.release() }
        )
    }
}
