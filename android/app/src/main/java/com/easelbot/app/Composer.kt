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

import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.layout.ContentScale

@Composable fun ColumnScope.Composer(session: Session, room: Room, board: Board?, sheet: String, show: (String)->Unit,
                         created: (String)->Unit, focus: FocusRequester, chat: Boolean, draw: (()->Unit)?, ink: Ink?, drawing: Boolean, clear: ()->Unit) {
    val library=room.library ?: return
    val role=library.role
    val owner=role==Role.OWN
    val comment=board!=null && role.commentsOnly(board)
    val scope=rememberCoroutineScope()
    val view=LocalView.current
    val context=LocalContext.current
    val key=board?.id ?: "new"
    var writing by remember(session,key) { session.drafts.getOrPut(key) {
        mutableStateOf(Writing(who=if(key=="new") "auto" else "none"))
    } }
    val text=writing.text
    val who=writing.who
    val selection=writing.model
    val chosenLevel=writing.level
    val model=room.models.find { it.key==selection.ifEmpty { board?.model?.takeUnless { key -> key=="/" } ?: room.standard } }
    val level=chosenLevel.ifEmpty { board?.level?.takeIf { model?.levels?.contains(it)==true } ?: model?.levels?.firstOrNull().orEmpty() }
    val agent=library.agents.find { it.s("id")==who }
    val name=when(who) {
        "auto" -> "Auto"
        "none" -> model?.name ?: board?.ai ?: "Choose AI"
        else -> agent?.s("name") ?: "Choose AI"
    }
    val working=board?.working==true
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    fun runAction(block: suspend ()->Unit) {
        if(busy) return
        busy=true; error=""
        scope.launch(Dispatchers.Main.immediate) {
            try { block() }
            catch (cancel: CancellationException) { throw cancel }
            catch (e: Exception) { error=e.explain() }
            finally { busy=false }
        }
    }
    val motion=remember { Animatable(1f) }
    fun send() {
        val manual=who=="none"
        runAction {
            val pictures=writing.pictures.toMutableList()
            if(ink!=null) {
                pictures+=session.attach(ink.bytes,ink.about,ink.crop)
                writing=writing.copy(pictures=pictures)
                clear()
            }
            val draft=Draft(text,pictures.firstOrNull()?.upload,model.takeIf { manual && (selection.isNotEmpty() || board==null) },
                level.takeIf { manual && (selection.isNotEmpty() || chosenLevel.isNotEmpty() || board==null) }.orEmpty(),who,
                pictures.joinToString(" ") { it.about }.trim(),pictures.drop(1).map { it.upload })
            val id=session.send(board,draft)
            writing=writing.copy(text="",pictures=emptyList())
            view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            scope.launch { motion.snapTo(.65f); motion.animateTo(1f,spring(1f,900f)) }
            if(board==null) created(id)
        }
    }
    val hasDraft=text.isNotBlank() || writing.pictures.isNotEmpty() || ink!=null
    val compact=windowHeightDp<500 || WindowInsets.ime.getBottom(LocalDensity.current)>0
    var offer by remember { mutableStateOf<Obj?>(null) }
    val offers=if(owner) board?.raw?.list("offers").orEmpty().filter { it.s("state")=="open" } else emptyList()
    val suggestions=board?.raw?.let { it.words("followups")+it.words("suggestions") }.orEmpty()
    if(board!=null && !comment && !drawing && chat && !hasDraft && (!compact && !working || offers.isNotEmpty() || suggestions.isNotEmpty())) {
        val ideas=suggestions+when {
            suggestions.isNotEmpty() -> emptyList()
            working || compact || !chat -> emptyList()
            board.status=="failed" -> listOf("Try again","Carry on")
            board.status=="stopped" -> listOf("Carry on")
            board.raw.s("mode")=="plan" -> listOf("Change the plan","Explain the plan")
            board.shot!=null -> listOf("Try a bolder version","Check it for mistakes","Make it work well on phones")
            else -> listOf("Tell me more","Make it simpler")
        }
        LazyRow(contentPadding=PaddingValues(horizontal=gutter),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            items(offers) { o ->
                Chip(o.s("title"),icon=Mark.Plus) { offer=o }
            }
            items(ideas.distinct()) { idea ->
                Chip(idea) {
                    writing=writing.copy(text=when(idea) {
                        "Try again" -> board.latest?.prompt.orEmpty()
                        "Carry on" -> "Carry on where you stopped."
                        else -> idea
                    })
                    focus.requestFocus()
                }
            }
        }
    }
    offer?.let { o ->
        Sheet(o.s("title"),{ offer=null }) {
            Words(o.s("note").ifBlank { o.s("description") }.plain())
            if(o.s("what")=="open") Words("Open this on your computer.")
            else for(yes in listOf(true,false)) Action(if(yes)"Accept" else "Decline",primary=yes,enabled=!busy) {
                runAction {
                    val id=o.s("id")
                    check(owner && id.matches(Regex("[a-zA-Z0-9_-]+")))
                    session.read("POST","/api/boards/$key/offers/$id",buildJsonObject { put("yes",yes) })
                    offer=null
                }
            }
        }
    }
    val keyboard=LocalSoftwareKeyboardController.current
    val ime=WindowInsets.ime.getBottom(LocalDensity.current)>0
    var expanded by remember(chat,drawing) { mutableStateOf(false) }
    val resting=board!=null && !drawing && !chat && !expanded && !hasDraft
    if(board==null) {
        StartPage(text,focus,Modifier.weight(1f),compact) { if(!busy) writing=writing.copy(text=it.take(20000)) }
    }
    LaunchedEffect(expanded) {
        if(expanded) {
            focus.requestFocus()
            keyboard?.show()
        }
    }
    var keyboardWasOpen by remember { mutableStateOf(false) }
    LaunchedEffect(ime) {
        if(!ime && keyboardWasOpen) expanded=false
        keyboardWasOpen=ime
    }
    val hint=when {
        comment -> "Add a comment"
        drawing -> "What should change?"
        working -> "Add a thought…"
        else -> "Ask for a change…"
    }
    Column(Modifier.fillMaxWidth().padding(horizontal=gutter,vertical=8.dp)
        .animateContentSize(spring(stiffness=1000f)).background(c.panel,panelShape)
        .padding(4.dp)) {
        if(error.isNotEmpty()) Row(verticalAlignment=Alignment.CenterVertically) {
            Words(error,14,color=c.accent,mod=Modifier.weight(1f).padding(start=8.dp),lines=2)
            Tap(Mark.Close,"Dismiss error") { error="" }
        }
        if(writing.pictures.isNotEmpty() || ink!=null) Row(Modifier.horizontalScroll(rememberScrollState()).padding(start=8.dp),
            verticalAlignment=Alignment.CenterVertically) {
            val thumb=Modifier.size(48.dp).clip(RoundedCornerShape(8.dp))
            for(pic in writing.pictures) {
                if(pic.crop!=null) Image(pic.crop.asImageBitmap(),"Circled area",thumb,contentScale=ContentScale.Crop)
                else Shot(session,pic.shot,"Attached photo",thumb)
                Tap(Mark.Close,"Remove photo",enabled=!busy) { writing=writing.copy(pictures=writing.pictures-pic) }
            }
            if(ink!=null) {
                Image(ink.crop.asImageBitmap(),"Circled area",thumb,contentScale=ContentScale.Crop)
                Tap(Mark.Close,"Remove circle",enabled=!busy,action=clear)
            }
        }
        if(busy) LinearProgressIndicator(Modifier.fillMaxWidth().height(2.dp),color=c.ink,trackColor=c.line)
        val inline=windowHeightDp<500 && windowWidthDp>=560
        val input: @Composable (Modifier)->Unit={ modifier ->
            Field(text,hint,modifier.focusRequester(focus),
                multiline=true,maximumLines=if(compact) 2 else 4) {
                if(!busy) writing=writing.copy(text=it.take(if(comment) 2000 else 20000))
            }
        }
        if(board!=null && !inline && !resting) input(Modifier)
        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
            if(resting) {
                Box(Modifier.weight(1f).clickable { expanded=true }.heightIn(min=48.dp).padding(horizontal=12.dp),
                    contentAlignment=Alignment.CenterStart) {
                    Words(hint,16,color=c.soft,lines=1)
                }
            } else if(board!=null && inline) input(Modifier.weight(3f))
            if(working && role.mayStop() && hasDraft) {
                Tap(Mark.Stop,"Stop work",tint=c.soft,enabled=!busy) { runAction { session.stop(board) } }
            }
            if(!comment && !resting) Tap(if(board==null) Mark.Picture else Mark.Plus,"Add a photo",enabled=!busy) { show("photo") }
            if(draw!=null && !comment) Tap(Mark.Pencil,"Draw to change",enabled=!busy,action=draw)
            if(owner && !working && !resting) {
                Row(Modifier.weight(1f).clickable(enabled=!busy) { show("models") }.heightIn(min=48.dp).padding(horizontal=8.dp),
                    verticalAlignment=Alignment.CenterVertically) {
                    Words(if(board==null && who=="auto" && windowWidthDp>=360 && LocalDensity.current.fontScale<1.4f) "AI · Auto" else name,16,600,mod=Modifier.weight(1f,false),lines=1)
                    Gap(4); Iconic(Mark.Down,size=16)
                }
                if(board==null && library.agents.isNotEmpty()) {
                    Row(Modifier.semantics { contentDescription="Choose agent" }.clickable(enabled=!busy) { show("agents") }.sizeIn(minHeight=48.dp,minWidth=48.dp).padding(horizontal=8.dp),
                        verticalAlignment=Alignment.CenterVertically) {
                        Iconic(Mark.People)
                        if(LocalDensity.current.fontScale<1.4f && windowWidthDp>=360) { Gap(8); Words("Agent",16,550) }
                    }
                }
            } else if(!resting) Spacer(Modifier.weight(1f))
            if(working && role.mayStop() && !hasDraft) {
                Tap(Mark.Stop,"Stop work",c.side,c.ink,!busy) { runAction { session.stop(board) } }
            } else if(!resting) Box(Modifier.graphicsLayer { scaleX=motion.value; scaleY=motion.value }) {
                Tap(Mark.Up,if(comment)"Post comment" else "Send request",
                    if(hasDraft)c.ink else c.side,if(hasDraft)c.panel else c.soft,hasDraft && !busy && (!drawing || ink!=null)) { send() }
            }
        }
    }
    if(sheet=="agents" && owner) Sheet("Agent",{ show("") }) {
        Option("Auto","Let Easelbot choose",checked=who=="auto") { writing=writing.copy(who="auto"); show("") }
        library.agents.forEach { item ->
            Option(item.s("name"),item.s("job").plain().take(100),checked=who==item.s("id")) {
                writing=writing.copy(who=item.s("id")); show("")
            }
        }
    }
    if(sheet=="models" && owner) Sheet("Choose AI or agent",{ show("") }) {
        if(room.modelError) Option("Try loading models again",icon=Mark.Refresh) { scope.launch(Dispatchers.Main.immediate) { session.loadModels() } }
        Option("Auto","Let Easelbot choose an agent",checked=who=="auto") { writing=writing.copy(who="auto") }
        for(m in room.models) {
            val picked=who=="none" && m.key==model?.key
            Option(m.name,m.from,checked=picked) { writing=writing.copy(model=m.key,who="none",level="") }
            if(picked && m.levels.isNotEmpty()) Option("Thinking level",level.replaceFirstChar(Char::uppercase),Mark.Clock) { show("think") }
        }
        if(library.agents.isNotEmpty()) {
            Gap(12); Words("Agents",16,600,c.soft)
            library.agents.forEach { item ->
                Option(item.s("name"),item.s("job").plain().take(100),checked=who==item.s("id")) { writing=writing.copy(who=item.s("id")) }
            }
        }
        Gap(12); Action("Done") { show("") }
    }
    if(sheet=="think" && owner) Sheet("Thinking level",{ show("models") }) {
        Words("More thinking can take longer.",color=c.soft,mod=Modifier.padding(12.dp))
        model?.levels?.forEach { value ->
            Option(value.replaceFirstChar(Char::uppercase),checked=value==level) { writing=writing.copy(level=value); show("models") }
        }
    }
    if(sheet=="photo" && !comment) PhotoOptions({ show("") }) { uri ->
        show("")
        runAction {
            val bytes=photoBytes(context,uri)
            writing=writing.copy(pictures=writing.pictures+session.attach(bytes))
        }
    }
}

private val starters=listOf(
    "Website" to "Build a website for my flower shop",
    "Web app" to "Make a shared recipe box for my family",
    "Game" to "Design a game about a tiny lighthouse",
    "Research" to "Compare hikes for a weekend in the Cascades",
    "Phone app" to "Make a phone app for tracking my runs",
    "Document" to "Write a field guide to local birds"
)

@Composable private fun StartPage(text: String,focus: FocusRequester,modifier: Modifier,compact: Boolean,edit: (String)->Unit) {
    val large=LocalDensity.current.fontScale>1.35f
    val keyboard=WindowInsets.ime.getBottom(LocalDensity.current)>0

    BoxWithConstraints(modifier.fillMaxWidth().padding(top=12.dp)) {
      val controller=LocalSoftwareKeyboardController.current
      LaunchedEffect(focus) {
          focus.requestFocus()
          controller?.show()
      }
      val strip=keyboard || compact || large || maxHeight<540.dp
      val showIdeas=maxHeight>if(large) 244.dp else 184.dp
      Column(Modifier.fillMaxSize()) {
        BasicTextField(text,edit,Modifier.weight(1f).fillMaxWidth().padding(horizontal=gutter).focusRequester(focus)
            .semantics { contentDescription="Describe your idea…" },textStyle=style(24,500,c.ink),cursorBrush=SolidColor(c.ink),
            decorationBox={ input ->
                Box {
                    if(text.isEmpty()) Words("What should we make?",24,500,c.soft)
                    input()
                }
            })
        if(text.isEmpty() && showIdeas) {
            val choice: @Composable (Int,Modifier)->Unit={ i,item ->
                val (kind,idea)=starters[i]
                Column(item.clip(tileShape).clickable { edit(idea); focus.requestFocus() }.padding(bottom=8.dp)) {
                    StarterArt(i,Modifier.fillMaxWidth().height(if(compact) 60.dp else 92.dp).clip(tileShape))
                    Gap(8)
                    Words(kind,16,600)
                }
            }
            if(strip) LazyRow(contentPadding=PaddingValues(horizontal=gutter),horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                items(starters.size) { i -> choice(i,Modifier.width(if(compact) 116.dp else 144.dp)) }
            } else {
                val cols=if(windowWidthDp>=600) 3 else 2
                Column(Modifier.padding(horizontal=gutter),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                    for(row in starters.indices.chunked(cols)) Row(horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                        for(i in row) choice(i,Modifier.weight(1f))
                    }
                }
            }
        }
    }
  }
}
