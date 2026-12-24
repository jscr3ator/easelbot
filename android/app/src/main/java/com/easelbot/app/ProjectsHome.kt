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

import androidx.compose.foundation.lazy.grid.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.runtime.saveable.rememberSaveableStateHolder

val layouts=listOf("Pictures","Garden","Board","Calendar")
private val places=listOf("Projects" to Mark.Layers,"Agents" to Mark.People,"Timeline" to Mark.Clock)
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Projects(session: Session, library: Library, back: ()->Unit, settings: ()->Unit,
                         open: (String)->Unit, initialSearch: String?=null, initial: String="") {
    val pager=rememberPagerState(when(initial) { "Agents","Wall" -> 1; "Timeline" -> 2; else -> 0 }) { places.size }
    val scope=rememberCoroutineScope()
    val tab=pager.settledPage
    var layout by rememberSaveable { mutableStateOf(if(initial in layouts) initial else "Pictures") }
    var wall by rememberSaveable { mutableStateOf(initial=="Wall") }
    var folder by rememberSaveable { mutableStateOf("") }
    var query by rememberSaveable { mutableStateOf(initialSearch) }
    var sheet by rememberSaveable { mutableStateOf(initial) }
    var review by remember { mutableStateOf<Pending?>(null) }
    var edit by remember { mutableStateOf(if(initial=="manage") library.projects.firstOrNull() else null) }
    val projects=library.projects
    val owner=library.role==Role.OWN
    val attention=remember(library) {
        if(owner) projects.flatMap { library.team(it) }.distinctBy { it.board?.id }.flatMap { agent ->
            agent.board?.asks.orEmpty().map { Pending(agent,it) }
        }.sortedByDescending { it.ask.s("kind")=="permission" } else emptyList()
    }
    val list=projects.filter { b -> (folder.isEmpty() || b.raw.s("folder")==folder) &&
        (query.isNullOrBlank() || b.title.contains(query.orEmpty(),true) || b.ai.contains(query.orEmpty(),true)) }
    val short=windowHeightDp<500
    val large=LocalDensity.current.fontScale>1.35f
    val state=rememberSaveableStateHolder()
    val refreshing by session.refreshing.collectAsState()
    Column(Modifier.fillMaxSize()) {
        val title=places[tab].first
        val actions: @Composable RowScope.()->Unit={
            if(tab==0) {
                Tap(Mark.Search,"Search projects") { query=if(query==null) "" else null }
                Tap(Mark.Grid,"Project layout") { sheet="layout" }
            }
            if(tab==1) Tap(if(wall) Mark.People else Mark.Grid,if(wall) "Office" else "Wall of screens") { wall=!wall }
            if(owner && short) Tap(Mark.Plus,"New project") { open("new") }
            Tap(Mark.Settings,"Settings",action=settings)
        }
        Row(Modifier.fillMaxWidth().padding(start=gutter,end=4.dp),verticalAlignment=Alignment.CenterVertically) {
            Row(Modifier.weight(1f).clickable(onClickLabel="Switch computer",onClick=back)
                .semantics { stateDescription="Connected" }.heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).background(c.green,CircleShape)); Gap(8)
                Words(session.computer.place.title(),16,550,c.soft,Modifier.weight(1f,false),2)
                Gap(4); Iconic(Mark.Down,c.soft,16)
            }
            if(short) { Words(title,20,650,mod=Modifier.weight(1f)); Gap(12) }
            actions()
        }
        if(!short) Words(title,if(large) 20 else 32,700,mod=Modifier.padding(start=gutter,bottom=4.dp).semantics { heading() })
        if(tab!=2 && attention.isNotEmpty() && !(short && query!=null)) {
            val first=attention.first()
            Row(Modifier.padding(horizontal=gutter,vertical=4.dp).fillMaxWidth().clip(panelShape)
                .background(c.panel).padding(horizontal=12.dp,vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
                RequestLabel(first,Modifier.weight(1f).clickable { review=first })
                Gap(8)
                val many=attention.size>1
                Box(Modifier.heightIn(min=48.dp).clickable(role=androidx.compose.ui.semantics.Role.Button) {
                    if(many) sheet="requests" else review=first
                },Alignment.Center) {
                    Words(if(many) "View ${attention.size}" else "Review",14,600,c.panel,
                        Modifier.background(c.ink,tileShape).padding(12.dp,8.dp))
                }
            }
        }
        if(tab==0 && query!=null) Row(Modifier.padding(horizontal=16.dp).background(c.side,RoundedCornerShape(12.dp)),verticalAlignment=Alignment.CenterVertically) {
            Field(query.orEmpty(),"Search projects",Modifier.weight(1f)) { query=it }
            Tap(Mark.Close,"Close search") { query=null }
        }
        PullToRefreshBox(refreshing,{ session.retry() },Modifier.weight(1f)) {
            HorizontalPager(pager,Modifier.fillMaxSize(),verticalAlignment=Alignment.Top) { page ->
              state.SaveableStateProvider("$page-$layout-$wall") {
                when {
                    page==1 -> Agents(session,library,wall,open)
                    page==2 -> Timeline(session,library,projects,open)
                    layout=="Garden" -> Scene("garden",library.scene(list),c.dark,Modifier.fillMaxSize(),open,session::picture)
                    layout=="Board" -> WorkBoard(session,library,list,open)
                    layout=="Calendar" -> CalendarPage(session,library,list,open)
                    else -> LazyVerticalGrid(GridCells.Adaptive(if(short) 240.dp else 320.dp),Modifier.fillMaxSize(),
                        contentPadding=PaddingValues(16.dp,4.dp,16.dp,20.dp),
                        verticalArrangement=Arrangement.spacedBy(12.dp),horizontalArrangement=Arrangement.spacedBy(16.dp)) {
                        if(library.folders.isNotEmpty()) item(span={ GridItemSpan(maxLineSpan) }) {
                            Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                                Chip("All",folder.isEmpty()) { folder="" }
                                library.folders.forEach { f -> Chip(f.s("name"),folder==f.s("id")) { folder=f.s("id") } }
                            }
                        }
                        if(list.isEmpty()) item(span={ GridItemSpan(maxLineSpan) }) {
                            Column(Modifier.fillMaxWidth().padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally) {
                                Bot(52); Gap(12)
                                Words(if(projects.isEmpty()) "No projects yet" else "No matches",24,600)
                                Words(if(projects.isEmpty()) "Your projects will appear here." else "Try another folder or name.",color=c.soft)
                            }
                        }
                        items(list,key={ it.id }) { b ->
                            Column(Modifier.animateItem().combinedClickable(onClick={ open(b.id) },
                                onLongClick=if(owner) ({ edit=b }) else null)) {
                                Cover(session,b,Modifier.fillMaxWidth().aspectRatio(1.6f).fly(b.id).clip(RoundedCornerShape(12.dp)))
                                Gap(12)
                                Row(verticalAlignment=Alignment.CenterVertically) {
                                    if(b.pinned) { Iconic(Mark.Pin,size=16); Gap(4) }
                                    Words(b.title,21,650,mod=Modifier.weight(1f),lines=2)
                                    Gap(8)
                                    Row(horizontalArrangement=Arrangement.spacedBy((-6).dp)) {
                                        library.team(b).take(7).forEach { Face(it.name,24) }
                                    }
                                }
                                Row(verticalAlignment=Alignment.CenterVertically) {
                                    if(b.working || b.status=="failed") {
                                        Box(Modifier.size(8.dp).background(if(b.state=="Working") c.green else c.accent,CircleShape)); Gap(8)
                                    }
                                    Words(b.summary,15,450,c.soft,lines=1)
                                }
                            }
                        }
                    }
                }
            }
          }
        }
        if(owner && !short) Row(Modifier.padding(horizontal=gutter,vertical=4.dp).clip(RoundedCornerShape(16.dp))
            .background(c.panel).clickable { open("new") }
            .fillMaxWidth().heightIn(min=56.dp).padding(horizontal=16.dp,vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
            Iconic(Mark.Plus); Gap(12)
            Words(session.drafts["new"]?.value?.text?.takeIf { it.isNotBlank() } ?: "What should we make?",17,450,c.soft,Modifier.weight(1f),2)
        }
        Row(Modifier.fillMaxWidth().selectableGroup().padding(vertical=4.dp)) {
            places.forEachIndexed { i,(label,icon) ->
                val tint=if(i==tab)c.ink else c.soft
                val target=Modifier.weight(1f).semantics { selected=i==tab }.clickable(role=androidx.compose.ui.semantics.Role.Tab) { scope.launch { pager.animateScrollToPage(i,animationSpec=spring(stiffness=1000f)) } }
                val item: @Composable ()->Unit={
                    Iconic(icon,tint,24); Gap(if(short) 8 else 4)
                    Words(label,if(large) 12 else 14,if(i==tab) 700 else 450,tint,center=true)
                }
                if(short) Row(target.heightIn(min=48.dp),horizontalArrangement=Arrangement.Center,verticalAlignment=Alignment.CenterVertically) { item() }
                else Column(target.heightIn(min=48.dp).padding(vertical=4.dp),horizontalAlignment=Alignment.CenterHorizontally) { item() }
            }
        }
    }
    if(sheet=="layout") ViewPicker("Project layout",layouts,layout,{ sheet="" }) {
        layout=it; sheet=""; folder=""
    }
    if(sheet=="requests" && attention.isNotEmpty()) Sheet("Needs you",{ sheet="" }) {
        attention.forEach { pending ->
            RequestLabel(pending,Modifier.fillMaxWidth().clickable { sheet=""; review=pending }.padding(vertical=12.dp))
        }
    }
    val selected=attention.find { it.agent.board?.id==review?.agent?.board?.id && it.ask==review?.ask }
    if(selected!=null) key(selected.ask) {
        Review(session,checkNotNull(selected.agent.board),selected.ask,selected.agent.project.title) { review=null }
    }
    LaunchedEffect(selected,attention.isEmpty()) {
        if(selected==null) review=null
        if(attention.isEmpty() && sheet=="requests") sheet=""
    }
    edit?.let { b -> if(owner) Manage(session,b) { edit=null } }
}
private data class Pending(val agent: Agent,val ask: Obj)

@Composable private fun RequestLabel(pending: Pending,modifier: Modifier) {
    Row(modifier.heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically) {
        Face(pending.agent.name,32)
        Gap(8)
        Column(Modifier.weight(1f)) {
            Words(pending.ask.question(),16,600,lines=3)
            Words(pending.agent.project.title,14,500,c.soft,lines=2)
        }
    }
}
@Composable private fun Manage(session: Session, b: Board, close: ()->Unit) {
    var name by remember { mutableStateOf(b.title) }
    val scope=rememberCoroutineScope()
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    fun save(action: suspend ()->Unit) {
        if(busy) return
        busy=true
        scope.launch {
            try { action(); close() } catch(e: Exception) { error=e.explain() } finally { busy=false }
        }
    }
    Sheet("Project",close) {
        Field(name,"Project name",Modifier.background(c.side,RoundedCornerShape(12.dp))) { name=it.take(100) }
        Option(if(b.pinned) "Unpin" else "Pin to top",icon=Mark.Pin) {
            save { session.change(b,buildJsonObject { put("pinned",!b.pinned) }) }
        }
        if(b.working) Option("Stop work",icon=Mark.Stop) { save { session.stop(b) } }
        if(error.isNotBlank()) Words(error,color=c.accent)
        Action("Rename",enabled=name.isNotBlank() && name!=b.title && !busy) {
            save { session.change(b,buildJsonObject { put("title",name.trim()) }) }
        }
    }
}
private fun Library.scene(projects: List<Board>): String {
    val ids=projects.map { it.id }.toSet()
    return JsonArray(boards.filter { it.id in ids || it.raw.s("helps") in ids }.map { it.raw }).toString()
}
@Composable private fun Agents(session: Session, library: Library, wall: Boolean, open: (String)->Unit) {
    val agents=library.projects.flatMap { library.team(it) }.sortedByDescending { it.board?.working==true }
    LazyVerticalGrid(if(wall) GridCells.Adaptive(140.dp) else GridCells.Fixed(1), Modifier.fillMaxSize(),
        contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(16.dp),horizontalArrangement=Arrangement.spacedBy(12.dp)) {
        if(!wall) item(span={ GridItemSpan(maxLineSpan) }) {
            Scene("office",library.scene(library.projects),c.dark,Modifier.fillMaxWidth().height(if(windowHeightDp<500) 220.dp else 320.dp),open,session::picture)
        }
        itemsIndexed(agents,key={ i,a -> a.board?.id ?: "starting$i" }) { _,a ->
            val b=a.board ?: a.project
            val latest=b.raw.obj("live").list("steps").lastOrNull()?.s("card")
            val shot=b.raw.list("turns").lastOrNull()?.list("trail")?.find { it.s("id")==latest }?.let { it.image() ?: it.list("seen").lastOrNull()?.image() } ?: b.shot
            Column(Modifier.animateItem().clickable { open(b.id) }) {
                if(wall) { Cover(session,b,Modifier.fillMaxWidth().aspectRatio(1.5f).clip(RoundedCornerShape(12.dp)),shot); Gap(8) }
                Row(verticalAlignment=Alignment.CenterVertically) {
                    if(!wall) {
                        Cover(session,b,Modifier.width(100.dp).aspectRatio(1.5f).clip(RoundedCornerShape(8.dp)),shot)
                        Gap(12)
                    }
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment=Alignment.CenterVertically) {
                            Face(a.name,24); Gap(4); Words(a.name,16,650,lines=2)
                        }
                        Words(a.line,15,500,lines=2)
                        Words(a.project.title,14,450,c.soft,lines=2)
                    }
                }
            }
        }
    }
}
