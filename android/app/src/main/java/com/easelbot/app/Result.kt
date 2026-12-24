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

import android.view.HapticFeedbackConstants

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.*
import android.os.Message
import androidx.compose.ui.viewinterop.AndroidView
import java.io.ByteArrayInputStream

// A new data: document has a unique opaque origin. Nothing in it inherits an app or website origin.
fun sealedPage(html: String): String {
    val policy="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline' data:; font-src data:; "+
        "script-src 'unsafe-inline' data: blob:; media-src data: blob:; base-uri 'none'; form-action 'none'; frame-src 'none'; connect-src 'none'"
    return """<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="$policy">""" + html
}
class LocalOnly(private val failed: ()->Unit): WebViewClient() {
    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest)=true
    // The first load is the page we hand over ourselves. Everything after it is something the page asked for.
    private val given=java.util.concurrent.atomic.AtomicBoolean()
    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
        if(request.url.scheme in setOf("data","blob") && (!request.isForMainFrame || given.compareAndSet(false,true))) null else
        WebResourceResponse("text/plain","utf-8",403,"Blocked",emptyMap(),ByteArrayInputStream(ByteArray(0)))
    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
        if(request.isForMainFrame) failed()
    }
    override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
        if(request.isForMainFrame) failed()
    }
    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { failed(); return true }
    private var started=false
    override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
        if(started || url!="about:blank" && url?.startsWith("data:")!=true) { view.stopLoading(); failed() }
        started=true
    }
    override fun onPageFinished(view: WebView,url: String?) {
        view.evaluateJavascript("!!(document.body && (document.body.innerText.trim() || document.querySelector('img,svg,canvas,video,input,button') || document.body.firstElementChild?.offsetHeight))") {
            if(it=="false") failed()
        }
    }
}
@SuppressLint("SetJavaScriptEnabled")
@Suppress("DEPRECATION")
fun lockedView(context: Context,failed: ()->Unit) = WebView(context).apply {
    // Without a fixed size, Android lays the page out with no height at all.
    layoutParams=android.view.ViewGroup.LayoutParams(-1,-1)
    isSaveEnabled=false
    importantForAutofill=android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
    CookieManager.getInstance().setAcceptThirdPartyCookies(this,false)
    settings.apply {
        allowFileAccess=false
        allowContentAccess=false
        allowFileAccessFromFileURLs=false
        allowUniversalAccessFromFileURLs=false
        blockNetworkLoads=true
        mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
        cacheMode=WebSettings.LOAD_NO_CACHE
        domStorageEnabled=false
        saveFormData=false
        savePassword=false
        databaseEnabled=false
        setGeolocationEnabled(false)
        setSupportMultipleWindows(true) // send requests to the rejecting callback, never reuse this window
        javaScriptCanOpenWindowsAutomatically=false
        javaScriptEnabled=true
        mediaPlaybackRequiresUserGesture=true
    }
    webViewClient=LocalOnly(failed)
    webChromeClient=object: WebChromeClient() {
        override fun onCreateWindow(view: WebView?,dialog: Boolean,gesture: Boolean,result: Message?)=false
        override fun onPermissionRequest(request: PermissionRequest) = request.deny()
        override fun onGeolocationPermissionsShowPrompt(origin: String,callback: GeolocationPermissions.Callback) =
            callback.invoke(origin,false,false)
        override fun onJsAlert(view: WebView,url: String,message: String,result: JsResult): Boolean { result.cancel(); return true }
        override fun onJsConfirm(view: WebView,url: String,message: String,result: JsResult): Boolean { result.cancel(); return true }
        override fun onJsPrompt(view: WebView,url: String,message: String,defaultValue: String?,result: JsPromptResult): Boolean { result.cancel(); return true }
    }
    setDownloadListener { _,_,_,_,_ -> }
}
@Composable fun Result(session: Session,b: Board,owner: Boolean,open: (String)->Unit) {
    var wide by rememberSaveable { mutableStateOf(false) }
    var picture by rememberSaveable { mutableStateOf(false) }
    var data by remember(b.id,b.shot,owner) { mutableStateOf<String?>(null) }
    val document=b.shot==null && b.paper!=null
    if(owner && !document) LaunchedEffect(session,b.shot,b.latest?.id,b.working) {
        if(!b.working || data==null) {
            data=try {
                session.single(b.id)?.let { withContext(Dispatchers.Default) {
                    sealedPage(it)
                } }
            } catch(e: CancellationException) { throw e } catch(_: Exception) { null }
        }
    }
    Column(Modifier.fillMaxSize()) {
        val page=data
        if(page!=null) Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal=gutter),
            verticalAlignment=Alignment.CenterVertically) {
            if(!picture) {
                Row {
                    for(computer in listOf(false,true)) {
                        val selected=computer==wide
                        val edge=if(computer) RoundedCornerShape(topEnd=12.dp,bottomEnd=12.dp)
                            else RoundedCornerShape(topStart=12.dp,bottomStart=12.dp)
                        Box(Modifier.semantics { this.selected=selected }.clickable { wide=computer }
                            .heightIn(min=48.dp).padding(vertical=4.dp).background(c.side,edge).padding(4.dp),
                            Alignment.Center) {
                            Words(if(computer) "Computer" else "Phone",14,600,if(selected)c.ink else c.soft,
                                Modifier.background(if(selected)c.panel else Color.Transparent,RoundedCornerShape(8.dp)).padding(12.dp,4.dp))
                        }
                    }
                }
            }
            if(b.shot!=null) TextAction(if(picture)"Use page" else "Picture") { picture=!picture }
        }
        Box(Modifier.weight(1f).fillMaxWidth().fly(b.id).clipToBounds()) {
            when {
                page!=null && !picture -> key(page,wide) {
                    BoxWithConstraints(Modifier.fillMaxSize()) {
                        val width=if(wide) 1280.dp else minOf(maxWidth,420.dp)
                        val scale=minOf(1f,maxWidth/width)
                        // The keyboard covers the page instead of squashing it.
                        val space=maxHeight
                        var tall by remember(maxWidth) { mutableStateOf(space) }
                        if(space>tall) tall=space
                        val context=LocalContext.current
                        val web=remember { runCatching { lockedView(context) { data=null } }.getOrNull() }
                        if(web!=null) AndroidView(factory={
                            web.apply { loadDataWithBaseURL(null,page,"text/html","utf-8",null) }
                        }, onRelease={ it.destroy() },modifier=Modifier.align(Alignment.TopCenter)
                            .wrapContentSize(Alignment.TopCenter,unbounded=true).size(width,tall/scale)
                            .graphicsLayer { scaleX=scale; scaleY=scale; transformOrigin=androidx.compose.ui.graphics.TransformOrigin(.5f,0f) })
                        else LaunchedEffect(Unit) { data=null }
                    }
                }
                b.shot!=null -> SavedPage(session,b.shot) { open(b.shot) }
                else -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(gutter),
                    horizontalAlignment=Alignment.CenterHorizontally) {
                    Document(b.page(),Modifier.widthIn(max=640.dp).fillMaxWidth().clip(panelShape),false)
                }
            }
        }
    }
}


// Size the page by width alone. A tap opens the zoomable viewer.
@Composable private fun SavedPage(session: Session,id: String,open: ()->Unit) {
    var attempt by remember(id) { mutableIntStateOf(0) }
    var failed by remember(id) { mutableStateOf(false) }
    val bitmap by produceState<android.graphics.Bitmap?>(null,session,id,attempt) {
        failed=false
        try { value=session.image(id,2200) }
        catch(e: CancellationException) { throw e }
        catch(_: Exception) { failed=true }
    }
    val page=bitmap
    when {
        page!=null -> Image(page.asImageBitmap(),"Saved page",Modifier.fillMaxWidth()
            .verticalScroll(rememberScrollState()).clickable(onClickLabel="Zoom",onClick=open)
            .aspectRatio(page.width.toFloat()/page.height),contentScale=androidx.compose.ui.layout.ContentScale.FillWidth)
        failed -> Tap(Mark.Refresh,"Retry picture") { attempt++ }
        else -> Box(Modifier.fillMaxWidth().aspectRatio(1.6f).background(c.side).testTag("decoding"))
    }
}
