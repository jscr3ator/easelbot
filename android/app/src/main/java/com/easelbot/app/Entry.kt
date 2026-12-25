package com.easelbot.app

import androidx.lifecycle.repeatOnLifecycle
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
import com.easelbot.app.link.Role
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.PathParser
import androidx.lifecycle.compose.collectAsStateWithLifecycle

private const val guide="On your computer, open Share → My other devices → Connect a phone."

@Composable private fun Illustration(compact: Boolean) {
    val ink=c.ink
    Box(Modifier.fillMaxWidth().height(if(compact) 112.dp else 216.dp).graphicsLayer { scaleX=if(compact) .55f else 1f; scaleY=scaleX },contentAlignment=Alignment.Center) {
        Canvas(Modifier.requiredSize(300.dp,216.dp)) {
            scale(size.width/300f,pivot=Offset.Zero) {
                val line=PathParser().parsePathString("M42 126C18 195 147 208 122 163C103 138 87 192 160 177C241 161 175 12 255 47").toPath()
                drawPath(line,ink,style=Stroke(1.8f,pathEffect=PathEffect.dashPathEffect(floatArrayOf(5f,6f))))
            }
        }
        Box(Modifier.offset((-83).dp,(-34).dp).rotate(-13f).shadow(4.dp,panelShape)
            .background(c.panel).padding(7.dp)) {
            Canvas(Modifier.size(100.dp,78.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xffbcdedb))) {
                drawCircle(Color(0xffffdb7a),14.dp.toPx(),Offset(size.width*.67f,size.height*.32f))
                drawPath(Path().apply {
                    moveTo(0f,size.height*.86f);lineTo(size.width*.38f,size.height*.37f)
                    lineTo(size.width,size.height);lineTo(0f,size.height)
                },Color(0xff58988b))
                drawPath(Path().apply {
                    moveTo(0f,size.height);lineTo(size.width*.77f,size.height*.52f)
                    lineTo(size.width,size.height*.8f);lineTo(size.width,size.height)
                },Color(0xff185c4c))
            }
        }
        Column(Modifier.offset(85.dp,28.dp).rotate(12f).shadow(4.dp,tileShape)
            .size(88.dp,106.dp).background(if(c.dark) Color(0xff303436) else c.panel).padding(14.dp)) {
            Iconic(Mark.Check,c.ink); Gap(8)
            for (w in listOf(58,44,55,32)) { Box(Modifier.size(w.dp,4.dp).background(if(c.dark)Color(0xff686d70) else c.line,CircleShape)); Gap(6) }
        }
        Box(Modifier.shadow(5.dp,panelShape)) { Bot(94) }
    }
}
@Composable private fun Brand(actions: @Composable RowScope.()->Unit={}) {
    Row(Modifier.fillMaxWidth().heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically) {
        Bot(32); Gap(8)
        Words("Easelbot",20,650,mod=Modifier.weight(1f))
        actions()
    }
}
@Composable fun Welcome(scan: ()->Unit, sign: ()->Unit, paste: ()->Unit, preview: (()->Unit)?=null) {
    BoxWithConstraints(Modifier.fillMaxSize().paper(),contentAlignment=Alignment.TopCenter) {
        val height=maxHeight
        val compact=maxHeight<700.dp || LocalDensity.current.fontScale>1.3f
        Column(Modifier.widthIn(max=480.dp).fillMaxWidth().verticalScroll(rememberScrollState())
            .heightIn(min=height).padding(gutter,8.dp),horizontalAlignment=Alignment.CenterHorizontally) {
            Brand()
            Spacer(Modifier.weight(1f))
            Illustration(compact)
            Words("Your canvases,\nwherever you go.",if(compact) 28 else 37,650,center=true)
            Gap(if(compact) 8 else 16)
            Words("Follow your AI and ask for changes. Your files stay on your computer.",if(compact) 15 else 17,color=c.soft,center=true)
            Spacer(Modifier.weight(1f))
            Gap(if(compact) 12 else 32)
            Words(guide,if(compact) 14 else 15,500,c.soft,Modifier.padding(horizontal=8.dp),center=true)
            Gap(if(compact) 8 else 16)
            Action("Scan QR code",mark=Mark.Scan,action=scan)
            Gap(8)
            Action("Sign in to Easelbot",primary=false,action=sign)
            Row(horizontalArrangement=Arrangement.Center,verticalAlignment=Alignment.CenterVertically) {
                TextAction("Paste link",paste)
                if(preview!=null) TextAction("Try demo",preview)
            }
        }
    }
}
@Composable fun TextAction(title: String, action: ()->Unit) {
    Box(Modifier.clip(RoundedCornerShape(12.dp)).clickable(role=androidx.compose.ui.semantics.Role.Button,onClick=action)
        .heightIn(min=48.dp).padding(12.dp,8.dp),Alignment.Center) { Words(title,15,600,c.ink) }
}

@Composable fun Entry(links: Links, mode: String, back: ()->Unit, entered: ()->Unit, initialProblem: String="") {
    val scope=rememberCoroutineScope()
    var name by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf(initialProblem) }
    val sign=mode=="sign"
    val scan=mode=="scan"
    fun submit(value: String) {
        if(busy) return
        busy=true
        problem=""
        scope.launch(Dispatchers.Main.immediate) {
            try {
                val chars=password.toCharArray()
                try {
                    withContext(Dispatchers.IO) {
                        if(sign) links.signIn(value.trim(),chars) else links.addLink(value.trim())
                    }
                } finally { chars.fill(' '); password="" }
                entered()
            } catch (cancel: CancellationException) { throw cancel }
            catch (e: Exception) {
                problem=if (e is java.io.IOException) e.explain() else e.message?.plain()?.take(180)?.ifBlank { e.explain() } ?: e.explain()
                busy=false
            }
        }
    }
    Column(Modifier.fillMaxSize()) {
        Header(if(sign) "Sign in" else if(scan) "Scan QR code" else "Connect a computer",back)
        Column(Modifier.widthIn(max=510.dp).align(Alignment.CenterHorizontally).verticalScroll(rememberScrollState()).padding(gutter)) {
            if(scan) {
                if(!busy && problem.isEmpty()) Scanner { submit(it) }
                Gap(16)
            } else { Bot(52); Gap(24) }
            Words(if(sign) "Use the account you made in Easelbot on your computer." else guide,18,500)
            Gap(20)
            if(!scan) {
                Field(name,if(sign) "Email or name" else "Paste your link",Modifier.background(c.panel,panelShape),
                    password=!sign) { name=it }
                Gap(12)
                if(sign) {
                    Field(password,"Password",Modifier.background(c.panel,panelShape),password=true) { password=it }
                    Gap(12)
                }
            }
            if(problem.isNotEmpty()) { Words(problem,16,500,c.accent); Gap(12) }
            if(busy) Words("Connecting…")
            else if(scan) { if(problem.isNotEmpty()) Action("Scan again") { problem="" } }
            else Action(if(sign) "Sign in" else "Connect", enabled=name.isNotBlank() && (!sign || password.isNotEmpty())) { submit(name) }
            if(demo) { Gap(16); Words("Demo only. Use invented details.",14,color=c.soft) }
        }
    }
}

fun Place.title() = name.ifBlank { if(role==Role.OWN) "My computer" else "${owner.ifBlank { "Someone" }}’s canvases" }
fun Role.label() = when(this) {
    Role.WATCH -> "Can watch"
    Role.BRING,Role.COMMENT -> "Can comment"
    Role.ASK -> "Can ask the AI"
    Role.OWN -> "Your computer"
}
@Composable fun Computers(places: List<Place>, open: (Place)->Unit, settings: ()->Unit,
                         connect: ()->Unit, refresh: suspend ()->Unit) {
    val scope=rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    fun check() {
        if(checking) return
        checking=true
        scope.launch(Dispatchers.Main.immediate) {
            try { withContext(Dispatchers.IO) { refresh() }; error="" }
            catch (e: Exception) { error=e.explain() }
            finally { checking=false }
        }
    }
    val life=androidx.lifecycle.compose.LocalLifecycleOwner.current
    LaunchedEffect(life) { life.repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.STARTED) { while(true) { check(); delay(60000) } } }
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.padding(gutter,8.dp)) { Brand {
            Tap(Mark.Refresh,"Refresh computers",enabled=!checking) { check() }
            Tap(Mark.Settings,"Settings",action=settings)
        } }
        if(checking) LinearProgressIndicator(Modifier.fillMaxWidth().height(2.dp),color=c.ink,trackColor=c.line) else Gap(2)
        LazyColumn(Modifier.weight(1f),contentPadding=PaddingValues(gutter,8.dp,gutter,24.dp)) {
            item { Words("Computers",34,650); Gap(8) }
            if(error.isNotBlank()) item { Words(error,color=c.accent); TextAction("Try again") { check() } }
            if(places.isEmpty()) item { Gap(24); Words("Open Easelbot on your computer and sign in, or scan its QR code.",color=c.soft) }
            for(own in listOf(true,false)) {
                val group=places.filter { (it.role==Role.OWN)==own }
                if(group.isNotEmpty()) item {
                    Gap(20); Words(if(own) "Yours" else "Shared with you",16,600,c.soft); Gap(8)
                }
                items(group,key={ it.room }) { p ->
                    Row(Modifier.fillMaxWidth().padding(bottom=8.dp).clip(panelShape).background(c.panel)
                        .clickable { open(p) }.padding(16.dp),verticalAlignment=Alignment.CenterVertically) {
                        Box(Modifier.size(44.dp).background(c.side,tileShape),Alignment.Center) { Iconic(Mark.Screen) }
                        Gap(12)
                        Column(Modifier.weight(1f)) {
                            Words(p.title(),18,600); Gap(4)
                            Row(verticalAlignment=Alignment.CenterVertically) {
                                Box(Modifier.size(8.dp).background(if(p.online)c.green else c.soft,CircleShape))
                                Gap(8)
                                Words((if(p.online)"On" else "Off") + if(own) "" else "  ·  "+p.role.label(),14,500,c.soft)
                            }
                        }
                        Iconic(Mark.Next,c.soft,18)
                    }
                }
            }
        }
        Action("Connect a computer",Modifier.fillMaxWidth().padding(16.dp),Mark.Plus,action=connect)
    }
}
@Composable fun Settings(mode: String, account: String?, place: Place?, back: ()->Unit, theme: (String)->Unit, counted: Boolean, count: (Boolean)->Unit,
                        computers: ()->Unit, signOut: ()->Unit, remove: (Place)->Unit, initialConfirmation: String="",
                        update: String?=null, get: ()->Unit={}) {
    var confirm by remember { mutableStateOf(initialConfirmation) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        Header("Settings",back)
        Column(Modifier.padding(gutter)) {
            if(update!=null) {
                Column(Modifier.background(c.panel,panelShape).padding(6.dp)) {
                    Option("Update to $update","Downloads in your browser. Android asks before it installs.",action=get)
                }
                Gap(24)
            }
            Words("Appearance",16,600,c.soft); Gap(8)
            Column(Modifier.background(c.panel,panelShape).padding(6.dp)) {
                for(name in listOf("Like my phone","Light","Dark")) Option(name,checked=mode==name) { theme(name) }
            }
            Gap(24)
            Words("Connection",16,600,c.soft); Gap(8)
            Column(Modifier.background(c.panel,panelShape).padding(6.dp)) {
                Option(place?.title() ?: "Computers",place?.role?.label() ?: "Choose a computer",Mark.Screen,action=computers)
                if(place!=null) Option("Remove computer") { confirm="Remove computer" }
            }
            Gap(24)
            Words("Privacy",16,600,c.soft); Gap(8)
            Column(Modifier.background(c.panel,panelShape).padding(6.dp)) {
                Option("Count this phone","Once a day the app says it was used, so we know how many people there are. No name, no ID, nothing about your projects.",
                    checked=counted) { count(!counted) }
            }
            Gap(24)
            if(account!=null) { Words(account,16,550); Gap(8) }
            Action("Sign out",primary=false) { confirm="Sign out" }
        }
    }
    if(confirm.isNotEmpty()) Sheet(confirm,{ confirm="" }) {
        Words(if(confirm=="Sign out") "This clears your connections on this phone." else "You’ll need a new link to connect again.")
        Gap(18)
        Action(confirm) { if(confirm=="Sign out") signOut() else place?.let(remove) }
        TextAction("Cancel") { confirm="" }
    }
}
