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

import android.graphics.Bitmap
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.pager.*
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size

val views=listOf("Chat","Result","Canvas","Story","Timeline","Map","Files")

@Composable fun CanvasPage(session: Session, room: Room, board: Board?, back: ()->Unit,
                         created: (String)->Unit, initialSheet: String="", earlier: Boolean=false) {
    val library=room.library ?: return
    val role=library.role
    val id=board?.id ?: "new"
    val prefs=LocalContext.current.getSharedPreferences("display",0)
    val pref="view.${session.computer.place.room}.$id"
    val start=initialSheet.takeIf { it in views } ?: prefs.getString(pref,null) ?: "Chat"
    val pager=rememberPagerState(views.indexOf(start).coerceAtLeast(0)) { views.size }
    val tab=views[pager.settledPage]
    LaunchedEffect(pager.settledPage) {
        if(board!=null && initialSheet.isEmpty()) prefs.edit().putString(pref,tab).apply()
    }
    var image by rememberSaveable { mutableStateOf<String?>(if(initialSheet=="viewer") board?.shot else null) }
    var sheet by rememberSaveable { mutableStateOf(initialSheet) }
    var askId by rememberSaveable { mutableStateOf(board?.asks?.firstOrNull()?.s("id")) }
    val question=board?.asks?.find { it.s("id")==askId }
    val focus=remember { FocusRequester() }
    val store=rememberSaveableStateHolder()
    val root=LocalView.current
    var bounds by remember { mutableStateOf(androidx.compose.ui.geometry.Rect.Zero) }
    val scope=rememberCoroutineScope()
    val short=windowHeightDp<500
    var frozen by remember { mutableStateOf<Bitmap?>(null) }
    var ink by remember { mutableStateOf<Ink?>(null) }
    var error by remember { mutableStateOf(false) }
    val strokes=remember(frozen) { mutableStateListOf<List<Offset>>() }
    fun clear() { ink=null; frozen=null }
    LaunchedEffect(role) { if(!role.mayAsk(board)) clear() }
    fun select(name: String) {
        sheet=""; image=null; clear()
        scope.launch { pager.animateScrollToPage(views.indexOf(name),animationSpec=spring(stiffness=1000f)) }
    }
    fun leave() {
        when { frozen!=null -> clear(); image!=null -> image=null; else -> back() }
    }
    BackHandler(frozen!=null || image!=null) { leave() }
    val draw: (()->Unit)? = if(board==null || frozen!=null || !role.mayAsk(board)) null else ({
        scope.launch {
            try {
                // From a text view, open the latest picture directly without including private chat.
                if(image==null && tab !in listOf("Result","Canvas","Story")) {
                    val latest=board.shot
                    if(latest==null) select("Result") else frozen=session.image(latest,2048)
                    return@launch
                }
                // Capture just the work surface. A software canvas also includes the embedded Android view.
                val scale=minOf(1f,2048f/maxOf(bounds.width,bounds.height))
                val bitmap=Bitmap.createBitmap((bounds.width*scale).toInt(),(bounds.height*scale).toInt(),Bitmap.Config.ARGB_8888)
                val canvas=android.graphics.Canvas(bitmap)
                canvas.scale(scale,scale)
                canvas.translate(-bounds.left,-bounds.top)
                root.draw(canvas)
                frozen=bitmap
            } catch(e: Exception) { error=true }
        }
        Unit
    })
    Column(Modifier.fillMaxSize()) {
        val large=LocalDensity.current.fontScale>1.35f
        val keyboard=WindowInsets.ime.getBottom(LocalDensity.current)>0
        if(!short || !keyboard) Row(Modifier.fillMaxWidth().padding(horizontal=8.dp,vertical=if(short) 0.dp else 4.dp),verticalAlignment=Alignment.CenterVertically) {
            Tap(if(image!=null || frozen!=null) Mark.Close else Mark.Back,
                when { frozen!=null -> "Cancel drawing"; image!=null -> "Close picture"; else -> "Back" },action=::leave)
            Gap(4)
            Column(Modifier.weight(1f)) {
                Words(when { frozen!=null -> if(large) "Circle" else "Circle to change"; board==null -> "New project"; else -> board.title },
                    20,650,mod=Modifier.semantics { heading() },lines=if(large || short) 2 else 3)
                if(large && board!=null && frozen==null && image==null) Status(board.badge(role))
            }
            if(frozen!=null) {
                Tap(Mark.Undo,"Undo circle",enabled=strokes.isNotEmpty()) { ink=null; strokes.removeAt(strokes.lastIndex) }
                Tap(Mark.Refresh,"Clear circles",enabled=strokes.isNotEmpty()) { ink=null; strokes.clear() }
            }
            if(!large && board!=null && frozen==null && image==null) { Gap(8); Status(board.badge(role)); Gap(8) }
        }
        if(board!=null && image==null && frozen==null && !(short && keyboard)) {
            val tabs=rememberLazyListState()
            LaunchedEffect(tab,large) {
                val index=views.indexOf(tab)
                val item=tabs.layoutInfo.visibleItemsInfo.find { it.index==index }
                if(item==null || item.offset<0 || item.offset+item.size>tabs.layoutInfo.viewportEndOffset)
                    tabs.animateScrollToItem(index,if(index==0) 0 else -24)
            }
            Row(verticalAlignment=Alignment.CenterVertically) {
                LazyRow(Modifier.weight(1f),state=tabs,contentPadding=PaddingValues(horizontal=4.dp)) {
                    items(views) { name ->
                        val active=tab==name
                        val inkColor=c.ink
                        Box(Modifier.semantics { selected=active }.clickable(role=androidx.compose.ui.semantics.Role.Tab) { select(name) }
                            .heightIn(min=48.dp).padding(horizontal=12.dp).drawBehind {
                                if(active) drawLine(inkColor,Offset(0f,size.height),Offset(size.width,size.height),6.dp.toPx(),StrokeCap.Round)
                            },Alignment.Center) {
                            Words(name,16,if(active) 700 else 500,if(active)c.ink else c.soft)
                        }
                    }
                }
                Tap(Mark.Grid,"All views") { sheet="views" }
            }
        }
        if(board!=null) Box(Modifier.weight(1f).fillMaxWidth().clipToBounds()) {
            // A live page paints above anything Compose puts over it, so it is hidden while the frozen picture is up.
            Box(Modifier.fillMaxSize().onGloballyPositioned { bounds=it.boundsInRoot() }.graphicsLayer { alpha=if(frozen==null) 1f else 0f }.background(c.bg)) {
                val shot=image
                val open: (String)->Unit={ image=it }
                when {
                    shot!=null -> ZoomPicture(session,shot)
                    else -> HorizontalPager(pager,Modifier.fillMaxSize().testTag("project-views"),userScrollEnabled=frozen==null && views[pager.settledPage]!="Canvas",
                        verticalAlignment=Alignment.Top) { index ->
                      val name=views[index]
                      store.SaveableStateProvider(name) {
                        when(name) {
                            "Chat" -> Chat(session,library,board,open,created,earlier) { askId=it; sheet="answer" }
                            "Result" -> Result(session,board,role==Role.OWN,open)
                            "Canvas" -> Spread(session,board,library,{ select("Story") },open)
                            "Story" -> Story(session,board,library,open)
                            "Timeline" -> Timeline(session,library,listOf(board),created,open)
                            "Map","Files" -> Parts(session,board,library,name=="Map",open)
                        }
                      }
                    }
                }
            }
            frozen?.let { bitmap ->
                DrawSurface(bitmap,session.pictureDispatcher,strokes) { mark ->
                    ink=mark
                    if(mark!=null) focus.requestFocus()
                }
            }
        }
        if(role!=Role.WATCH && (board!=null || role==Role.OWN))
            Composer(session,room,board,sheet,{ sheet=it },created,focus,tab=="Chat" && image==null && frozen==null,draw,ink,frozen!=null,::clear)
        else Words("You can watch this canvas.",15,500,c.soft,Modifier.padding(16.dp))
    }
    if(error) Sheet("Couldn’t capture this view",{ error=false }) { Words("Open a picture and try again.") }
    if(sheet=="views") ViewPicker("All views",views,tab,{ sheet="" },::select)
    if(sheet=="answer" && role.mayAnswer() && board!=null && question!=null) key(question) {
        Review(session,board,question) { sheet="" }
    }
    LaunchedEffect(question) { if(question==null && sheet=="answer") sheet="" }
}

@Composable private fun Bubble(text: String) {
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.End) {
        Words(text,17,450,mod=Modifier.fillMaxWidth(.86f).wrapContentWidth(Alignment.End)
            .background(c.side,RoundedCornerShape(16.dp)).padding(16.dp,12.dp))
    }
}

@Composable fun Chat(session: Session,library: Library,b: Board,picture: (String)->Unit,
                     open: (String)->Unit,expanded: Boolean,answer: (String)->Unit) {
    val list=rememberLazyListState()
    val scope=rememberCoroutineScope()
    val newest by remember { derivedStateOf { !list.canScrollBackward } }
    val role=library.role
    val mates=library.team(b).drop(1)
    Box(Modifier.fillMaxSize(),Alignment.BottomCenter) {
        LazyColumn(Modifier.widthIn(max=680.dp).fillMaxHeight().testTag("conversation"),state=list,reverseLayout=true,
            contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(16.dp,Alignment.Bottom)) {
            if(b.working && b.asks.isEmpty() || b.status in listOf("stopped","failed")) item("live") {
                Row(Modifier.fillMaxWidth().semantics { liveRegion=LiveRegionMode.Polite },verticalAlignment=Alignment.CenterVertically) {
                    Face(b.latest?.who.orEmpty().ifBlank { b.ai }); Gap(8)
                    Words(b.summary,16,550,if(b.status=="failed") c.accent else c.ink,lines=2)
                }
            }
            items(b.asks,key={ "ask-"+it.s("id") }) { ask ->
                Column(Modifier.fillMaxWidth().background(c.panel,RoundedCornerShape(12.dp))
                    .padding(16.dp)) {
                    Words(ask.question(),19,600)
                    if(role.mayAnswer()) {
                        Gap(12)
                        Action(if(ask.s("kind")=="permission") "Review request" else "Answer question") { answer(ask.s("id")) }
                    } else Words("Only the owner can answer.",color=c.soft)
                }
            }
            items(b.comments.asReversed()) { comment ->
                Words(comment.label,15,600,c.soft)
                if(comment.note.isNotBlank()) Words(comment.note)
                comment.shot?.let { Shot(session,it,"Picture",Modifier.fillMaxWidth().aspectRatio(1.6f),open={ picture(it) }) }
            }
            if(mates.isNotEmpty()) item("crew") {
                LazyRow(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    items(mates) { a -> Row(Modifier.clickable(enabled=a.board!=null) { a.board?.let { open(it.id) } }.heightIn(min=48.dp),
                        verticalAlignment=Alignment.CenterVertically) { Face(a.name); Gap(4); Words(a.name,14,550) } }
                }
            }
            if(b.turns.isEmpty()) item { Words("Ready for your first message",20,600) }
            items(b.turns.asReversed(),key={ "turn-"+it.id }) { turn ->
                Column(Modifier.fillMaxWidth(),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                    Bubble(turn.prompt)
                    for(s in turn.steps) when(s.kind) {
                        "given" -> s.shot?.let { shot ->
                            Shot(session,shot,"Attachment",Modifier.align(Alignment.End).size(120.dp).clip(RoundedCornerShape(12.dp)),open={ picture(shot) })
                        }
                        "comment" -> { Bubble(s.label); if(s.note.isNotBlank()) Reading(s.note) }
                    }
                    val steps=remember(turn.steps) { turn.steps.filterNot { it.kind in setOf("given","comment","picture") } }
                    if(steps.isNotEmpty()) {
                        var show by rememberSaveable { mutableStateOf(expanded) }
                        Row(Modifier.clickable { show=!show }.heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically) {
                            Iconic(if(show) Mark.Down else Mark.Next,c.soft,16); Gap(8)
                            Words(remember(steps) { summaryOf(steps) },15,550,c.soft,lines=2)
                        }
                        if(show) for(s in steps.distinctBy { it.label to it.failed }) Words(s.label+if(s.failed)" · Failed" else "",15,500,if(s.failed)c.accent else c.soft)
                    }
                    if(turn==b.latest && b.working && turn.plan.size>1) Column {
                        for(p in turn.plan) Row(Modifier.padding(vertical=4.dp),verticalAlignment=Alignment.CenterVertically) {
                            if(p.state=="done") Iconic(Mark.Check,c.green,16)
                            else Box(Modifier.size(16.dp).border(1.dp,if(p.state=="now") c.ink else c.dot,CircleShape))
                            Gap(8); Words(p.name,15,if(p.state=="now") 650 else 450,if(p.state=="now") c.ink else c.soft)
                        }
                    }
                    if(turn.reply.isNotEmpty()) Reading(turn.reply)
                    val pictures=turn.pictures.ifEmpty { if(turn==b.latest && b.turns.none { b.shot in it.pictures }) listOfNotNull(b.shot) else emptyList() }
                    val before=pictures.dropLast(1).takeLast(12)
                    if(before.isNotEmpty()) LazyRow(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        items(before) { shot -> Shot(session,shot,"Earlier picture",Modifier.size(96.dp,60.dp).clip(RoundedCornerShape(8.dp)),open={ picture(shot) }) }
                    }
                    pictures.lastOrNull()?.let { shot ->
                        val frame=Modifier.widthIn(max=if(windowHeightDp<500) 220.dp else 600.dp).fillMaxWidth().aspectRatio(1.6f)
                        Shot(session,shot,"Result", (if(turn==b.latest && shot==b.shot) frame.fly(b.id) else frame)
                            .clip(RoundedCornerShape(12.dp)),open={ picture(shot) })
                    }
                    if(turn==b.latest && b.shot==null && b.paper!=null)
                        Document(b.paper,Modifier.fillMaxWidth().aspectRatio(1.6f).fly(b.id).clip(RoundedCornerShape(12.dp)))
                }
            }
        }
        if(!newest) Box(Modifier.padding(8.dp).shadow(3.dp,CircleShape)) {
            Tap(Mark.Down,"Newest message",c.panel) { scope.launch { list.animateScrollToItem(0) } }
        }
    }
}
