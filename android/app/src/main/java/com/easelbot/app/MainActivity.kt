@file:OptIn(androidx.compose.animation.ExperimentalSharedTransitionApi::class)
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

import android.app.Application
import android.os.Bundle
import androidx.activity.*
import androidx.activity.compose.setContent
import androidx.core.view.WindowCompat
import androidx.lifecycle.*
import androidx.lifecycle.compose.*
import androidx.navigation.compose.*


class CompanionModel(app: Application): AndroidViewModel(app) {
    val links: Links?=provideLinks(app)
    private val count=Count(app)
    var counted by mutableStateOf(count.on)
        private set
    fun counted(value: Boolean) { counted=value; count.on=value }
    fun used() { viewModelScope.launch(Dispatchers.IO) { count.say() } }
    private val updates=Updates(app)
    /** The newer version, if there is one, and if it should be shown on its own: "Not now" keeps it to the settings. */
    var update by mutableStateOf<String?>(null)
        private set
    var telling by mutableStateOf(false)
        private set
    fun look() { viewModelScope.launch {
        val found=withContext(Dispatchers.IO) { updates.look() } ?: return@launch
        if(found!=update) { update=found; telling=!updates.quiet(found) }
    } }
    fun later() { update?.let(updates::later); telling=false }
    private val prefs=app.getSharedPreferences("display",0)
    var mode by mutableStateOf(prefs.getString("theme",null) ?: "Like my phone")
        private set
    fun theme(value: String) {
        mode=value
        prefs.edit().putString("theme",value).apply()
    }
    var session by mutableStateOf<Session?>(null)
        private set
    private var loading: Job?=null
    fun connect(computer: Computer?) {
        loading?.cancel()
        session=computer?.let { Session(it) }
        session?.let { current -> loading=viewModelScope.launch { current.run() } }
    }
}
class MainActivity: ComponentActivity() {
    private val model by viewModels<CompanionModel>()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val dark=when(model.mode) {
                "Dark" -> true
                "Light" -> false
                else -> isSystemInDarkTheme()
            }
            SideEffect {
                WindowCompat.getInsetsController(window,window.decorView).apply {
                    isAppearanceLightStatusBars=!dark
                    isAppearanceLightNavigationBars=!dark
                }
            }
            Theme(dark) {
                Box(Modifier.fillMaxSize().background(c.bg).safeDrawingPadding().imePadding(),Alignment.TopCenter) {
                    val links=model.links
                    if(links!=null) App(model,links)
                    else Notice("Connection unavailable","This build doesn’t include the Easelbot connection service.")
                }
            }
        }
    }
    override fun onStart() { super.onStart(); model.links?.visible(true); model.used(); model.look() }
    private var touched=0L
    // Somebody is reading: the line stays open. Told at most once every 20 seconds.
    override fun onUserInteraction() {
        super.onUserInteraction()
        val now=android.os.SystemClock.elapsedRealtime()
        if(now-touched>20000) { touched=now; model.links?.visible(true) }
    }
    override fun onStop() { model.links?.visible(false); super.onStop() }
}

@Composable private fun App(model: CompanionModel, links: Links) {
    val places by links.places.collectAsStateWithLifecycle()
    val account by links.account.collectAsStateWithLifecycle()
    val nav=rememberNavController()
    val scope=rememberCoroutineScope()
    val session=model.session
    val start=rememberSaveable { if(places.isEmpty() && account==null) "welcome" else "computers" }
    val route by nav.currentBackStackEntryAsState()
    var problem by remember { mutableStateOf("") }
    var opening by remember { mutableStateOf(false) }
    var rootRoute by rememberSaveable { mutableStateOf(start) }
    fun root(path: String) {
        nav.navigate(path) {
            popUpTo(rootRoute) { inclusive=true }
            launchSingleTop=true
        }
        rootRoute=path
    }
    fun back() {
        // A quick second tap lands on a page that is already leaving, and must never close the last one.
        val here=nav.currentBackStackEntry?.lifecycle?.currentState
        if(nav.previousBackStackEntry!=null && here==androidx.lifecycle.Lifecycle.State.RESUMED) nav.popBackStack()
    }
    fun computers() { root("computers") }
    fun settings() { nav.navigate("settings") }
    fun open(id: String) {
        nav.navigate("board/$id") { popUpTo("projects"); launchSingleTop=true }
    }
    fun connect(place: Place) {
        if(opening) return
        opening=true
        scope.launch(Dispatchers.Main.immediate) {
            try {
                val computer=withContext(Dispatchers.IO) { links.open(place.room) }
                model.connect(computer)
            } catch(e: Exception) { problem=e.explain(); return@launch }
            finally { opening=false }
            nav.navigate("projects")
        }
    }
    val web=LocalUriHandler.current
    fun get() {
        val version=model.update ?: return
        // No browser is rare, but it must not close the app.
        try { web.openUri(download(version)); model.later() } catch(_: IllegalArgumentException) { model.later(); problem="Open easelbot.com on this phone to get the update." }
    }
    val dest=route?.destination?.route
    val boardId=route?.arguments?.getString("id")?.boardId()
    val linkState=session?.computer?.state?.collectAsStateWithLifecycle()?.value
    DisposableEffect(session,boardId,linkState) {
        // Watching is also what opens the line, so it must not wait for the line.
        if(linkState==LinkState.Ready || linkState==LinkState.Idle) session?.computer?.watch(boardId)
        onDispose { session?.computer?.watch(null) }
    }
    LaunchedEffect(dest) {
        if(dest=="computers" || dest=="welcome") model.connect(null)
        if((dest=="projects" || dest=="board/{id}") && session==null) computers()
    }
    SharedTransitionLayout(Modifier.widthIn(max=880.dp).fillMaxSize()) {
        val host=this
        NavHost(nav,startDestination=start,
            enterTransition={ fadeIn(spring(stiffness=600f))+slideInHorizontally(spring(stiffness=500f)) { it/9 } },
            exitTransition={ fadeOut(spring(stiffness=600f)) },
            popEnterTransition={ fadeIn(spring(stiffness=500f)) },
            popExitTransition={ fadeOut(spring(stiffness=600f))+slideOutHorizontally(spring(stiffness=500f)) { it/7 } }) {
            composable("welcome") {
                Welcome({ nav.navigate("scan") },{ nav.navigate("sign") },{ nav.navigate("paste") },
                    if(demo) ({ scope.launch(Dispatchers.Main.immediate) { links.signIn("demo",charArrayOf('x')); computers() }; Unit }) else null)
            }
            listOf("scan","sign","paste").forEach { mode ->
                composable(mode) { Entry(links,mode,::back,::computers) }
            }
            composable("computers") {
                Computers(places,::connect,::settings,{ nav.navigate("welcome") },links::refresh)
            }
            composable("settings") {
                Settings(model.mode,account,session?.computer?.place,::back,model::theme,model.counted,model::counted,::computers,
                    { links.signOut(); model.connect(null); root("welcome") },
                    { links.remove(it.room); model.connect(null); computers() },update=model.update,get=::get)
            }
            for(path in listOf("projects","board/{id}")) composable(path) { entry ->
                if(session!=null) CompositionLocalProvider(LocalShared provides host,LocalDestination provides this) {
                    val room by session.room.collectAsStateWithLifecycle()
                    val library=room.library
                    val id=entry.arguments?.getString("id")
                    val board=library?.boards?.find { it.id==id }
                    when {
                        room.connection!=LinkState.Ready || library==null || room.problem!=null -> Connection(room,::computers) {
                            scope.launch(Dispatchers.Main.immediate) {
                                try {
                                    if(room.connection==LinkState.Ready) session.retry()
                                    else { session.read("GET","/api/state?me"); session.retry() }
                                } catch (e: Exception) { problem=e.explain() }
                            }
                        }
                        id==null -> Projects(session,library,::back,::settings,::open)
                        board!=null || id=="new" && library.role==Role.OWN -> CanvasPage(session,room,board,::back,::open)
                        else -> Notice("Canvas unavailable","It may have moved or stopped being shared.",button="Projects",retry=::back)
                    }
                }
            }
        }
    }
    if(opening) Box(Modifier.fillMaxSize(),Alignment.Center) {
        Box(Modifier.size(80.dp).background(c.panel,CircleShape),Alignment.Center) {
            CircularProgressIndicator(color=c.ink)
        }
    }
    // Never in the middle of a canvas: only on the pages where nothing is going on.
    if(model.telling && problem.isEmpty() && dest in listOf("welcome","computers","projects","settings")) model.update?.let { UpdateSheet(it,::get,model::later) }
    if(problem.isNotEmpty()) Sheet("Connection problem",{ problem="" }) {
        Words(problem)
        Gap(16); Action("Back") { problem="" }
    }
}
