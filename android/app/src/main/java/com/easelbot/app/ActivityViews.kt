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

import java.time.*
import java.time.format.DateTimeFormatter
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.pager.*
import androidx.compose.foundation.text.selection.SelectionContainer

data class Moment(val b: Board,val who: String,val at: Long,val title: String,val shot: String?=null,val step: Step?=null,
                  val run: String="",val request: String="",val prompt: String="") {
    val local=Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault())
}
fun Library.history(projects: List<Board>): List<Moment> = buildList {
    for(b in projects) {
        // Earlier helpers remain part of a project's history after a new turn.
        val cast=listOf(team(b).first())+b.raw.list("team").filter { it.s("state")!="left" }.map {
            Agent(b,boards.find { source -> source.id==it.s("board") },it.s("name"),it)
        }
        for(agent in cast) {
            val source=agent.board ?: continue
            val joined=agent.info.time("at")
            val parent=if(joined>0) b.turns.lastOrNull { it.at<=joined } ?: b.turns.firstOrNull() else b.latest
            for(turn in source.turns) {
                val request=if(source==b) turn else parent ?: turn
                val run=source.id+"/"+turn.id
                val actor=turn.who.ifBlank { agent.name }
                fun event(who: String,at: Long,title: String,shot: String?=null,step: Step?=null) {
                    add(Moment(b,who,at,title,shot,step,run,request.id,request.prompt))
                }
                val time=turn.at.takeIf { it>0 } ?: source.updated
                if(source==b) event("You",time,turn.prompt)
                val shots=turn.frames.map { it.shot }.toSet()
                for(step in turn.steps+turn.frames) {
                    val frame=step in turn.frames
                    if(step.kind=="page" && step.shot in shots && !frame) continue
                    val who=if(step.kind in listOf("given","comment")) "You" else actor
                    event(who,step.at.takeIf { it>0 } ?: time,
                        (if(frame) {
                            val sentence=turn.reply.plain().lineSequence().first().substringBefore(". ")
                            if(sentence.isBlank()) turn.prompt else sentence.trimEnd('.')+if(sentence.last() in "!?") "" else "."
                        } else step.label)+if(step.failed) " · Failed" else "",
                        step.shot.takeUnless { !frame && it in shots },step)
                    if(step.note.isNotBlank()) event(actor,step.at.takeIf { it>0 } ?: time,step.note.plain())
                }
                if(turn.reply.isNotBlank()) event(actor,time+turn.took,turn.reply.plain())
            }
            for(step in source.comments) add(Moment(b,agent.name,step.at.takeIf { it>0 } ?: source.updated,
                step.note.ifBlank { step.label },step.shot,step))
        }
    }
}.sortedBy { it.at }

@Composable fun Timeline(session: Session, library: Library, projects: List<Board>, open: (String)->Unit,
                         picture: ((String)->Unit)?=null) {
    var query by rememberSaveable { mutableStateOf("") }
    val moments=remember(library,projects) { library.history(projects).asReversed() }
    val groups=remember(moments,query) { moments.filter {
        it.title.contains(query,true) || it.b.title.contains(query,true) || it.who.contains(query,true)
    }.groupBy { it.local.toLocalDate() } }
    Column {
        Row(Modifier.padding(gutter,8.dp).background(c.side,RoundedCornerShape(12.dp)).padding(start=12.dp),verticalAlignment=Alignment.CenterVertically) {
            Iconic(Mark.Search,c.soft,20)
            Field(query,"Search timeline",Modifier.weight(1f)) { query=it }
            if(query.isNotEmpty()) Tap(Mark.Close,"Clear search") { query="" }
        }
        LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(16.dp)) {
            if(groups.isEmpty()) item { Words(if(query.isBlank()) "No activity yet" else "No matches",color=c.soft) }
            groups.forEach { (day,events) ->
                item(key=day.toString()) {
                    Words(day.format(DateTimeFormatter.ofPattern("EEE, MMM d")),22,650,mod=Modifier.padding(vertical=8.dp))
                }
                val runs=events.groupBy { Triple(it.b.id,it.run,it.who) }.values.toList()
                items(runs) { run ->
                    val m=run.first()
                    val shots=run.mapNotNull { it.shot }.distinct()
                    val lines=run.filter { it.shot==null || it.step?.kind!="page" }.map { it.title }.filter(String::isNotBlank)
                        .distinct().ifEmpty { listOf(m.title) }
                    var full by remember(m.run,m.who,m.b.id) { mutableStateOf(false) }
                    Row(Modifier.fillMaxWidth().clickable {
                        if(picture==null) open(m.b.id) else full=!full
                    }.heightIn(min=48.dp).padding(vertical=12.dp)) {
                        Face(m.who,32); Gap(12)
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment=Alignment.CenterVertically) {
                                Words(m.who+if(picture==null) " · "+m.b.title else "",16,600,mod=Modifier.weight(1f),lines=2)
                                Gap(8); Words(m.local.format(DateTimeFormatter.ofPattern("HH:mm")),14,450,c.soft)
                            }
                            for((i,line) in lines.take(if(full) lines.size else 4).withIndex()) {
                                Gap(4)
                                Words(line,16,if(i==0) 450 else 400,if(i==0)c.ink else c.soft,
                                    lines=if(full) Int.MAX_VALUE else 2)
                            }
                            if(!full && lines.size>4) { Gap(4); Words("${lines.size-4} more steps",14,550,c.soft,Modifier.clickable { full=true }.heightIn(min=32.dp)) }
                            if(shots.isNotEmpty()) {
                                Gap(8)
                                LazyRow(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                                    items(shots,key={ it }) { id ->
                                        Shot(session,id,m.title,Modifier.size(120.dp,76.dp).clip(RoundedCornerShape(8.dp)),
                                            open={ if(picture==null) open(m.b.id) else picture(id) })
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable fun CalendarPage(session: Session, library: Library, list: List<Board>, open: (String)->Unit) {
    val byDay=remember(library,list) { library.history(list).groupBy { it.local.toLocalDate() } }
    var day by rememberSaveable { mutableLongStateOf((byDay.keys.maxOrNull() ?: LocalDate.now()).toEpochDay()) }
    val date=LocalDate.ofEpochDay(day)
    val month=date.withDayOfMonth(1)
    val pad=month.dayOfWeek.value-1
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(gutter)) {
        item {
            Row(verticalAlignment=Alignment.CenterVertically) {
                Tap(Mark.Back,"Previous month") { day=date.minusMonths(1).toEpochDay() }
                Words(month.format(DateTimeFormatter.ofPattern("MMMM yyyy")),20,650,mod=Modifier.weight(1f),center=true)
                Tap(Mark.Next,"Next month") { day=date.plusMonths(1).toEpochDay() }
            }
            val days=rememberScrollState()
            val cellWidth=maxOf(48.dp,with(LocalDensity.current) { 36.sp.toDp() },
                (minOf(880,windowWidthDp).dp-gutter*2)/7)
            Column(Modifier.horizontalScroll(days).width(cellWidth*7)) {
            Row { "MTWTFSS".forEach { Words("$it",14,600,c.soft,Modifier.weight(1f),center=true) } }
            repeat((month.lengthOfMonth()+pad+6)/7) { week ->
                Row {
                    repeat(7) { i ->
                        val d=month.plusDays((week*7+i-pad).toLong())
                        val selected=d==date
                        val active=d.month==month.month
                        val shot=byDay[d]?.lastOrNull { it.shot!=null }?.shot
                        Column(Modifier.weight(1f).clickable(enabled=active) { day=d.toEpochDay() }.heightIn(min=48.dp)
                            .padding(2.dp).background(if(selected)c.ink else Color.Transparent,RoundedCornerShape(8.dp)).padding(2.dp),horizontalAlignment=Alignment.CenterHorizontally) {
                            if(active) {
                                Words(d.dayOfMonth.toString(),15,550,if(selected)c.panel else c.ink)
                                if(shot!=null) Shot(session,shot,"Work on $d",Modifier.fillMaxWidth().height(24.dp).clip(RoundedCornerShape(4.dp)))
                                else if(d in byDay) Box(Modifier.size(6.dp).background(c.green,CircleShape))
                            }
                        }
                    }
                }
            }
            }
            Gap(16); Words(date.format(DateTimeFormatter.ofPattern("EEEE, MMM d")),20,650)
        }
        val projects=byDay[date].orEmpty().map { it.b }.distinctBy { it.id }
        if(projects.isEmpty()) item { Words("No work on this day",color=c.soft) }
        items(projects) { b -> Option(b.title,b.summary.take(96),Mark.Layers) { open(b.id) } }
    }
}

@Composable fun WorkBoard(session: Session,library: Library,list: List<Board>,open: (String)->Unit) {
    val lanes=listOf("Next","Being made","Needs you","Done")
    val tasks=remember(library,list) {
        buildList {
            for(b in list) {
                if(b.working) b.parts.forEach { part ->
                    add(Triple(when(part.state) { "now" -> 1; "done" -> 3; else -> 0 },b,part.name))
                }
                for(a in library.team(b)) {
                    val work=a.board ?: b
                    if(work==b && b.parts.isNotEmpty() && b.working && b.asks.isEmpty()) continue
                    add(Triple(when(work.state) { "Failed","Needs you","Stopped" -> 2; "Working" -> 1; "Empty" -> 0; else -> 3 },
                        work,if(work==b) b.summary else a.name+" · "+a.line))
                }
            }
        }
    }
    LazyRow(Modifier.fillMaxSize(),contentPadding=PaddingValues(16.dp),horizontalArrangement=Arrangement.spacedBy(20.dp)) {
        items(listOf(1,2,0,3).filter { lane -> tasks.any { it.first==lane } }) { i ->
            val title=lanes[i]
            val entries=tasks.filter { it.first==i }
            Column(Modifier.width(232.dp)) {
                Words("$title  ${entries.size}",19,650,if(i==2)c.accent else c.ink)
                Gap(12)
                LazyColumn(verticalArrangement=Arrangement.spacedBy(20.dp)) {
                    items(entries) { (_,b,detail) ->
                        Column(Modifier.clickable { open(b.id) }) {
                            Cover(session,b,Modifier.fillMaxWidth().aspectRatio(1.8f).clip(RoundedCornerShape(12.dp)))
                            Gap(8); Words(b.title,17,600,lines=2); Words(detail,15,450,c.soft,lines=3)
                        }
                    }
                }
            }
        }
    }
}
fun Step.section()=when(path.substringAfterLast('.').lowercase()) {
    "html","htm","vue","svelte","astro","php" -> "Pages"
    "css","scss","sass","less","woff","ttf" -> "Looks"
    "png","jpg","webp","jpeg","gif","svg" -> "Pictures"
    "csv","json","xml","sql","db" -> "Data"
    "md","txt","pdf","docx" -> "Writing"
    "ini","toml","yml","yaml" -> "Settings"
    else -> "Behaviour"
}
fun Step.changes(): String {
    if(failed) return "Couldn’t finish this change"
    if(text.isEmpty() || old.isBlank()) return label
    val before=old.lines().toSet()
    val now=text.lines().toSet()
    val plus=(now-before).filter { it.isNotBlank() }
    val removed=(before-now).filter { it.isNotBlank() }
    if(section()=="Writing" && plus.isNotEmpty()) return "Added “${plus.first().plain().take(70)}”"
    if(plus.isEmpty() && removed.isNotEmpty()) return "Took something out"
    if(section()=="Looks") return when {
        plus.any { "color" in it || "background" in it } -> "Changed the colours"
        plus.any { "font" in it } -> "Changed the lettering"
        else -> "Changed the layout"
    }
    return label
}
// Match whole local references, preferring relative paths. Never guess between duplicate names.
fun connections(files: Map<String,List<Moment>>): Map<String,Set<String>> {
    val names=files.keys.groupBy { it.substringAfterLast('/') }
    val tokens=Regex("""[\s"'<>=()\x60,;]+""")
    return files.mapValues { (source,steps) ->
        buildSet {
            for(m in steps) {
                val s=m.step ?: continue
                if(s.failed || s.op=="read" || s.section()!="Pages") continue
                for(token in s.text.split(tokens)) {
                    val ref=token.substringBefore('#').substringBefore('?')
                    if('.' !in ref || ':' in ref || ref.startsWith("//")) continue
                    val parts=if(ref.startsWith('/')) mutableListOf() else source.split('/').dropLast(1).toMutableList()
                    ref.split('/').forEach { when(it) {
                        ".." -> parts.removeLastOrNull()
                        "", "." -> Unit
                        else -> parts.add(it)
                    } }
                    val path=parts.joinToString("/").takeIf { it in files }
                        ?: names[ref]?.singleOrNull() ?: continue
                    if(source!=path) add(path)
                }
            }
        }
    }
}
private fun readable(path: String): String {
    val label=fileName(path).removePrefix("the ")
    return (if(label=="a picture") path.substringAfterLast('/').substringBeforeLast('.').replace('-',' ') else label)
        .replaceFirstChar(Char::uppercase)
}
@Composable fun Parts(session: Session,b: Board,library: Library,map: Boolean, picture: (String)->Unit) {
    val files=remember(library,b) { library.history(listOf(b)).filter { it.step?.kind=="file" && it.step.op!="read" }
        .groupBy { it.step!!.path.replace(Regex("^.*/copies/[^/]+/"),"").removePrefix(b.raw.s("dir")+"/") } }
    var selected by rememberSaveable { mutableStateOf("") }
    val linked=remember(files) { connections(files) }
    val groups=files.keys.groupBy { files.getValue(it).last().step!!.section() }
    var query by rememberSaveable { mutableStateOf("") }
    val line=c.dot
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(16.dp)) {
        if(map) item {
            Row(verticalAlignment=Alignment.CenterVertically) {
                Cover(session,b,Modifier.width(104.dp).height(68.dp).clip(RoundedCornerShape(8.dp)))
                Gap(12); Words(b.title,20,650,lines=2)
            }
        } else item { Field(query,"Find a file",Modifier.background(c.side,RoundedCornerShape(12.dp))) { query=it } }
        if(files.isEmpty()) item { Gap(20); Words("No files changed yet",color=c.soft) }
        for((group,paths) in groups) {
            val shown=paths.filter { it.contains(query,true) || fileName(it).contains(query,true) }
            if(shown.isEmpty()) continue
            item {
                Row(Modifier.branch(map,16,line).padding(start=if(map)44.dp else 0.dp,top=16.dp,bottom=12.dp),
                    verticalAlignment=Alignment.CenterVertically) {
                    if(map) { Iconic(Mark.Layers); Gap(8) }
                    Words(group,19,650)
                }
            }
            items(shown,key={ it }) { path ->
                val step=files.getValue(path).last().step!!
                val title=readable(path)
                Column(Modifier.branch(map,16,line,false).branch(map,56,line)
                    .padding(start=if(map)84.dp else 0.dp).clickable { selected=path }.heightIn(min=48.dp).padding(vertical=8.dp)) {
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Iconic(Mark.File,c.soft,20); Gap(12)
                        Column(Modifier.weight(1f)) {
                            Words(title,17,600)
                            if(!map) Words(path,14,500,c.soft)
                            else if(!linked[path].isNullOrEmpty()) Words("Uses "+linked.getValue(path).joinToString(" and ") { readable(it).lowercase() },15,450,c.soft)
                            if(!map) Words(step.changes(),15,450,c.soft)
                        }
                        Iconic(Mark.Next,c.soft,16)
                    }
                }
            }
        }
    }
    files[selected]?.let { changes ->
        Sheet(readable(selected),{ selected="" }) {
            Words(selected,15,500,c.soft)
            Gap(12)
            for(path in linked[selected].orEmpty()) Option(readable(path),"Used here",Mark.File) { selected=path }
            if(changes.last().step!!.text.isBlank() && changes.last().step!!.shot==null && library.role==Role.OWN) {
                var expanded by remember(selected) { mutableStateOf(false) }
                TextAction(if(expanded)"Hide contents" else "Show contents") { expanded=!expanded }
                if(expanded) {
                    val body by produceState("Opening…",selected) {
                        value=try {
                            session.read("GET","/api/boards/${b.id}/file?path=${android.net.Uri.encode(selected)}")
                                .s("text").ifBlank { "Open this file on your computer." }
                        } catch(e: CancellationException) { throw e } catch(e: Exception) { e.explain() }
                    }
                    SelectionContainer { CodeLine(body) }
                }
            }
            val revisions=changes.asReversed().distinctBy { it.step!!.let { s -> listOf(s.text,s.old,s.shot,s.label) } }
            for(m in revisions) key(m) {
                val step=m.step!!
                HorizontalDivider(color=c.line); Gap(12)
                Words(m.who+" · "+m.local.format(DateTimeFormatter.ofPattern("MMM d, HH:mm")),14,500,c.soft)
                Words(step.changes(),17,600)
                step.shot?.let { id -> Shot(session,id,"Picture",Modifier.fillMaxWidth().aspectRatio(1.6f),open={ selected=""; picture(id) }) }
                if(step.text.isNotBlank()) {
                    var expand by remember { mutableStateOf(false) }
                    TextAction(if(expand)"Hide contents" else if(step.paper!=null)"Read document" else "Show code") { expand=!expand }
                    if(expand && step.paper!=null) Reading(step.paper.text) else if(expand) SelectionContainer {
                        Column(Modifier.horizontalScroll(rememberScrollState())) {
                            if(step.old.isNotBlank()) { Words("Before",16,600); CodeLine(step.old); Words("Now",16,600) }
                            CodeLine(step.text)
                        }
                    }
                }
                Gap(16)
            }
        }
    }
}
private fun Modifier.branch(show: Boolean, start: Int, color: Color, fork: Boolean=true) = if(!show) this else drawBehind {
    val x=start.dp.toPx()
    drawLine(color,Offset(x,0f),Offset(x,size.height),2.dp.toPx())
    if(fork) {
        drawLine(color,Offset(x,center.y),Offset(x+20.dp.toPx(),center.y),2.dp.toPx())
        drawCircle(color,4.dp.toPx(),Offset(x,center.y))
    }
}
