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
import androidx.compose.foundation.gestures.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.rememberTextMeasurer
import kotlin.math.*

@Composable fun ZoomPicture(session: Session,id: String) {
    key(session,id) {
        var zoom by remember { mutableFloatStateOf(1f) }
        var shift by remember { mutableStateOf(Offset.Zero) }
        var picture by remember { mutableStateOf<Bitmap?>(null) }
        var failed by remember { mutableStateOf(false) }
        var attempt by remember { mutableIntStateOf(0) }
        LaunchedEffect(attempt) {
            failed=false
            try { picture=session.image(id,2200) }
            catch(e: CancellationException) { throw e } catch(_: Exception) { failed=true }
        }
        val bitmap=picture
        BoxWithConstraints(Modifier.fillMaxSize().clipToBounds(),contentAlignment=Alignment.Center) {
            if(bitmap!=null) {
                val w=constraints.maxWidth.toFloat()
                val h=constraints.maxHeight.toFloat()
                val base=if(w>h && bitmap.width>bitmap.height) min(w,h*bitmap.width/bitmap.height) else w
                val height=base*bitmap.height/bitmap.width
                fun move(point: Offset, pan: Offset,factor: Float) {
                    val next=(zoom*factor).coerceIn(1f,8f)
                    val pos=point+(shift-point)*(next/zoom)+pan
                    shift=Offset(pos.x.coerceIn(min(0f,w-base*next),0f),pos.y.coerceIn(min(0f,h-height*next),0f))
                    zoom=next
                }
                Canvas(Modifier.fillMaxSize().pointerInput(bitmap,w,h) {
                    detectTransformGestures { point,pan,factor,_ -> move(point,pan,factor) }
                }.pointerInput(bitmap,w,h) {
                    detectTapGestures(onDoubleTap={ if(zoom>1f) { shift=Offset.Zero; zoom=1f } else move(it,Offset.Zero,2.5f) })
                }) {
                    val y=shift.y+max(0f,(h-height*zoom)/2)
                    drawImage(bitmap.asImageBitmap(),dstOffset=IntOffset((shift.x+max(0f,(w-base*zoom)/2)).roundToInt(),y.roundToInt()),
                        dstSize=IntSize((base*zoom).roundToInt(),(height*zoom).roundToInt()),filterQuality=FilterQuality.Medium)
                }
            } else if(failed) Tap(Mark.Refresh,"Retry picture") { attempt++ }
            else Box(Modifier.fillMaxSize().background(c.side).testTag("decoding"))
        }
    }
}

private data class Tile(val moment: Moment,val rect: androidx.compose.ui.geometry.Rect)
private data class Caption(val text: String,val point: Offset,val width: Float)
private class LayoutPlan(val width: Float) {
    var height=0f
    val captions=mutableListOf<Caption>()
    val tiles=mutableListOf<Tile>()
    val links=mutableListOf<Pair<Offset,Offset>>()
    val rest=mutableListOf<Pair<Int,androidx.compose.ui.geometry.Rect>>()
}

/** One request on the canvas: what matters most on the way, then the result. `more` steps are left to Story. */
internal data class Chapter(val shown: List<Moment>,val more: Int)
internal fun chapter(all: List<Moment>,most: Int=6): Chapter {
    val main=all.lastOrNull { it.shot!=null && it.step?.kind=="page" } ?: all.lastOrNull { it.shot!=null } ?: all.last()
    fun weight(m: Moment)=when {
        m.step?.kind=="given" || m.step?.kind=="comment" -> 4
        m.shot!=null && m.step?.kind=="page" -> 3
        m.shot!=null && m.step?.kind=="file" -> 2
        m.shot!=null -> 1
        else -> 0
    }
    val older=all.filter { it!==main }
    val kept=if(older.size<=most) older else older.withIndex()
        .sortedWith(compareByDescending<IndexedValue<Moment>> { weight(it.value) }.thenByDescending { it.index })
        .take(most).sortedBy { it.index }.map { it.value }
    return Chapter(kept+main,older.size-kept.size)
}

private fun heading(prompt: String,number: Int): String {
    val line=prompt.plain().lineSequence().first().substringBefore(". ").trimEnd('.')
    if(line.isBlank()) return "Request $number"
    if(line.length<=60) return line
    return line.take(56).substringBeforeLast(' ').trimEnd(',',':').ifBlank { "Request $number" }
}

// Lay out the work in logical units. Pair single studies, reserving a whole
// row for revisions. The text measurement uses the actual system font scale.
private fun arrange(chapters: List<Chapter>,ratios: Map<String,Float>,wide: Boolean,
                    measure: (String,Float)->Float): LayoutPlan {
    val groups=chapters.map { it.shown }
    val plan=LayoutPlan(if(wide) 960f else 384f)
    fun aspect(m: Moment)=ratios[m.shot] ?: 1.5f
    fun tile(m: Moment,x: Float,y: Float,width: Float,maxHeight: Float): Tile {
        val r=aspect(m)
        val w=min(width,maxHeight*r)
        val left=x+(width-w)/2
        return Tile(m,androidx.compose.ui.geometry.Rect(left,y,left+w,y+w/r))
    }
    var index=0
    var previous: Tile?=null
    while(index<groups.size) {
        val count=when {
            wide -> min(3,groups.size-index)
            groups[index].size==1 && groups.getOrNull(index+1)?.size==1 -> 2
            else -> 1
        }
        val row=groups.subList(index,index+count)
        val weights=row.map { group ->
            when {
                group.size>1 -> 1.65f
                aspect(group.last())<.85f -> .68f
                else -> 1f
            }
        }
        var x=8f
        val y=plan.height
        for((n,group) in row.withIndex()) {
            val width=(plan.width-16-(count-1)*24)*weights[n]/weights.sum()
            val recent=group.last()
            val older=group.dropLast(1)
            val title=heading(recent.prompt,index+n+1)
            val top=y+measure(title,width)+10
            plan.captions+=Caption(title,Offset(x,y),width)
            val mainWidth=if(older.isEmpty()) width else width*.60f
            val main=tile(recent,x+width-mainWidth,top,mainWidth,if(wide) 256f else 304f)
            val smallCols=if(older.size>2) 2 else 1
            val smallWidth=(width-mainWidth-20-(smallCols-1)*8)/smallCols
            var rowTop=top
            for(batch in older.chunked(smallCols)) {
                val tiles=batch.mapIndexed { i,m -> tile(m,x+i*(smallWidth+8),rowTop,smallWidth,smallWidth*1.4f) }
                plan.links+=tiles.last().rect.centerRight to main.rect.centerLeft
                plan.tiles+=tiles
                rowTop=tiles.maxOf { it.rect.bottom }+8
            }
            val more=chapters[index+n].more
            if(more>0) {
                plan.rest+=more to androidx.compose.ui.geometry.Rect(x,rowTop,x+width-mainWidth-20,rowTop+44)
                rowTop+=52
            }
            if(n>0 && older.isEmpty()) previous?.let { plan.links+=it.rect.centerRight to main.rect.centerLeft }
            plan.tiles+=main
            previous=main
            plan.height=max(plan.height,max(main.rect.bottom,rowTop-8)+28)
            x+=width+24
        }
        index+=count
    }
    plan.height-=16
    return plan
}

@Composable fun Spread(session: Session,b: Board,library: Library,story: ()->Unit={},open: (String)->Unit) {
    val groups=remember(b,library) {
        library.history(listOf(b)).filter { it.shot!=null || it.step?.paper!=null || it.step?.kind=="comment" }
            .ifEmpty { listOf(Moment(b,b.ai,b.updated,b.summary,b.shot,prompt=b.title)) }
            .groupBy { it.request }.values.sortedBy { group ->
                b.turns.indexOfFirst { it.id==group.first().request }.takeIf { it>=0 } ?: Int.MAX_VALUE
            }.map { group ->
                chapter(group.asReversed().distinctBy { it.shot ?: it.step }.asReversed())
            }
    }
    val ids=remember(groups) { groups.flatMap { it.shown }.mapNotNull { it.shot }.distinct() }
    val ratios by produceState<Map<String,Float>?>(null,session,ids) {
        val found=java.util.concurrent.ConcurrentHashMap<String,Float>()
        coroutineScope {
            // Match Shot's decode width so the fitted view can reuse the session cache.
            // The newest work first, three at a time.
            val reading=launch { ids.asReversed().chunked(3).forEach { batch -> batch.map { id -> async {
                try {
                    val bitmap=session.image(id,512)
                    found[id]=bitmap.width.toFloat()/bitmap.height
                } catch(e: CancellationException) { throw e } catch(_: Exception) { found[id]=1.5f }
            } }.awaitAll() } }
            // A slow picture must not hold back the others.
            if(withTimeoutOrNull(2500) { reading.join() }==null) { value=found.toMap(); reading.join() }
        }
        value=found.toMap()
    }
    val dot=c.dot
    val link=c.soft.copy(alpha=.6f)
    val motion=android.animation.ValueAnimator.areAnimatorsEnabled()
    BoxWithConstraints(Modifier.fillMaxSize().clipToBounds()) {
        val w=constraints.maxWidth.toFloat().coerceAtLeast(1f)
        val h=constraints.maxHeight.toFloat().coerceAtLeast(1f)
        val density=LocalDensity.current
        val wide=w>h*1.4f && groups.size>1
        val measurer=rememberTextMeasurer()
        val textStyle=style(17,650,c.ink)
        val plan=remember(groups,ratios,wide,density,measurer) {
            arrange(groups,ratios.orEmpty(),wide) { text,width ->
                val px=with(density) { width.dp.roundToPx() }
                measurer.measure(text,textStyle,constraints=Constraints(maxWidth=px)).size.height/density.density
            }
        }
        val fit=min(w/plan.width,h/plan.height)*.96f
        val origin=Offset((w-plan.width*fit)/2,(h-plan.height*fit)/2+6*fit)
        // A long project would be too small to read, so it opens on the newest work instead.
        val readable=w/plan.width*.96f
        val home=if(fit<readable*.5f) readable else fit
        val start=if(home==fit) origin else Offset((w-plan.width*home)/2,h-(plan.height+20)*home)
        var zoom by remember(w,h) { mutableFloatStateOf(home) }
        var shift by remember(w,h) { mutableStateOf(start) }
        var moved by remember(w,h) { mutableStateOf(false) }
        // New work and arriving pictures never pull away the spot someone is looking at.
        LaunchedEffect(plan,home,start) { if(!moved) { zoom=home; shift=start } }
        val scope=rememberCoroutineScope()
        var fling by remember(plan) { mutableStateOf<Job?>(null) }
        DisposableEffect(plan) { onDispose { fling?.cancel() } }
        fun place(p: Offset) {
            shift=Offset(p.x.coerceIn(w*.15f-plan.width*zoom,w*.85f),
                p.y.coerceIn(h*.15f-plan.height*zoom,h*.85f))
        }
        val decay=rememberSplineBasedDecay<Offset>()
        Box(Modifier.fillMaxSize().testTag("spread").drawBehind {
            val space=(20f*zoom).coerceAtLeast(12.dp.toPx())
            var x=shift.x%space
            while(x<size.width) {
                var y=shift.y%space
                while(y<size.height) { drawCircle(dot,1.dp.toPx(),Offset(x,y)); y+=space }
                x+=space
            }
            for((start,end) in plan.links) {
                val a=shift+start*zoom
                val b=shift+end*zoom
                val mid=(a.x+b.x)/2
                drawPath(Path().apply { moveTo(a.x,a.y); cubicTo(mid,a.y,mid,b.y,b.x,b.y) },
                    link,style=Stroke(1.5.dp.toPx()))
            }
        }.pointerInput(w,h,plan) {
            awaitEachGesture {
                val tracker=VelocityTracker()
                val initial=awaitFirstDown(false)
                fling?.cancel()
                tracker.addPosition(initial.uptimeMillis,initial.position)
                var dragged=false
                var pinched=false
                var travel=Offset.Zero
                do {
                    val event=awaitPointerEvent()
                    if(event.changes.size>1) pinched=true
                    val point=event.calculateCentroid(false)
                    val delta=event.calculatePan()
                    travel+=delta
                    val change=event.changes.first()
                    tracker.addPosition(change.uptimeMillis,change.position)
                    if(point != Offset.Unspecified && (dragged || travel.getDistance()>viewConfiguration.touchSlop || event.changes.size>1)) {
                        dragged=true
                        moved=true
                        val next=(zoom*event.calculateZoom()).coerceIn(fit*.65f,maxOf(home*4,6*density.density))
                        val target=point+(shift-point)*(next/zoom)+delta
                        zoom=next
                        place(target)
                        event.changes.forEach { it.consume() }
                    }
                } while(event.changes.any { it.pressed })
                if(dragged && !pinched && motion) {
                    val v=tracker.calculateVelocity()
                    fling=scope.launch {
                        Animatable(shift,Offset.VectorConverter).animateDecay(Offset(v.x,v.y),decay) { place(value) }
                    }
                }
            }
        }.pointerInput(plan,home) {
            detectTapGestures(onDoubleTap={ p ->
                fling?.cancel()
                moved=true
                val q=(p-shift)/zoom
                val rect=plan.tiles.firstOrNull { it.rect.contains(q) }?.rect
                val target=if(zoom>home*1.2f) home else if(rect==null) home*2 else min(w/rect.width,h/rect.height)*.92f
                val goal=if(target==home) start else Offset(w/2,h/2)-(rect?.center ?: q)*target
                val from=shift
                val old=zoom
                fling=scope.launch { animate(0f,1f,animationSpec=spring(stiffness=1000f)) { t,_ ->
                    zoom=old+(target-old)*t; place(from+(goal-from)*t)
                } }
            })
        }) {
            fun Modifier.at(point: Offset,width: Float)=wrapContentSize(Alignment.TopStart,unbounded=true)
                .width(width.dp).graphicsLayer {
                    transformOrigin=TransformOrigin(0f,0f)
                    scaleX=zoom/density.density; scaleY=scaleX
                    translationX=shift.x+point.x*zoom; translationY=shift.y+point.y*zoom
                }
            for(caption in plan.captions) Words(caption.text,17,650,mod=Modifier.at(caption.point,caption.width))
            val viewport=androidx.compose.ui.geometry.Rect(-shift/zoom,androidx.compose.ui.geometry.Size(w/zoom,h/zoom))
            val resolution=if(zoom>3f) 1536 else 512
            for((m,rect) in plan.tiles) if(viewport.overlaps(rect)) key(m.request,m.shot,m.step) {
                val frame=Modifier.at(rect.topLeft,rect.width).height(rect.height.dp).clip(RoundedCornerShape(8.dp))
                if(m.shot!=null) Shot(session,m.shot,m.title,frame,decodeWidth=resolution,open={ open(m.shot) })
                else Document(m.step?.paper ?: Paper(false,m.title),frame)
            }
            for((more,rect) in plan.rest) Box(Modifier.at(rect.topLeft,rect.width).height(rect.height.dp).clip(RoundedCornerShape(8.dp))
                .background(c.side).clickable(role=androidx.compose.ui.semantics.Role.Button,onClickLabel="Show every step",onClick=story),Alignment.Center) {
                Words("+$more more steps",14,600,c.soft,lines=1)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Story(session: Session,b: Board,library: Library,open: (String)->Unit) {
    val film=remember(library,b) {
        library.history(listOf(b)).filter { it.shot!=null || it.step?.paper!=null }
            .distinctBy { it.shot ?: it.step }.ifEmpty { listOf(Moment(b,b.ai,b.updated,b.summary)) }
    }
    var index by rememberSaveable { mutableIntStateOf(0) }
    var playing by remember { mutableStateOf(false) }
    val i=index.coerceIn(film.indices)
    val m=film[i]
    LaunchedEffect(playing,i) {
        if(playing) { delay(2800); if(i==film.lastIndex) playing=false else index++ }
    }
    val short=windowHeightDp<600
    val strip=rememberLazyListState()
    LaunchedEffect(i) { strip.animateScrollToItem((i-1).coerceAtLeast(0)) }
    val landscape=windowHeightDp<500
    val stage: @Composable (Modifier)->Unit={ mod ->
        Box(mod,Alignment.Center) {
            Crossfade(m,animationSpec=tween(180),label="Story") { frame ->
                if(frame.shot!=null) Shot(session,frame.shot,frame.title,Modifier.fillMaxSize(),large=true,open={ playing=false; open(frame.shot) })
                else Document(frame.step?.paper ?: b.page(),Modifier.fillMaxSize())
            }
        }
    }
    val controls: @Composable ()->Unit={
        if(!short) {
            Row(Modifier.padding(horizontal=gutter,vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
                Face(m.who); Gap(8)
                Words(m.who,16,600,mod=Modifier.weight(1f),lines=1)
                Words(m.local.format(java.time.format.DateTimeFormatter.ofPattern("MMM d, HH:mm")),14,500,c.soft)
            }
        }
        Words(m.title,17,550,mod=Modifier.padding(horizontal=gutter),lines=if(short) 1 else 2)
        if(film.size>1 && (!short || landscape)) {
            Gap(if(landscape) 8 else 16)
            LazyRow(state=strip,contentPadding=PaddingValues(horizontal=gutter),horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                itemsIndexed(film) { n,frame ->
                    val shape=RoundedCornerShape(8.dp)
                    val thumb=Modifier.size(116.dp,76.dp).clip(shape).semantics { selected=i==n }.clickable { index=n; playing=false }
                        .then(if(n==i) Modifier.border(2.dp,c.ink,shape) else Modifier.alpha(.65f))
                    if(frame.shot!=null) Shot(session,frame.shot,frame.title,thumb)
                    else Box(thumb.background(c.side),Alignment.Center) { Iconic(Mark.File) }
                }
            }
        }
        if(film.size>1) Row(Modifier.padding(start=4.dp,end=gutter,top=4.dp),verticalAlignment=Alignment.CenterVertically) {
            Tap(if(playing) Mark.Pause else Mark.Play,if(playing)"Pause" else "Play") {
                if(!playing && i==film.lastIndex) index=0
                playing=!playing
            }
            Slider(i.toFloat(),{ index=it.roundToInt(); playing=false },Modifier.weight(1f).heightIn(min=48.dp),
                valueRange=0f..film.lastIndex.toFloat(),
                thumb={ Box(Modifier.size(16.dp).background(c.ink,CircleShape)) },
                track={ state ->
                    Box(Modifier.fillMaxWidth().height(4.dp).background(c.dot,CircleShape)) {
                        Box(Modifier.fillMaxHeight().fillMaxWidth(state.value/film.lastIndex).background(c.ink,CircleShape))
                    }
                })
            Gap(16)
            Words("${i+1} / ${film.size}",14,550,c.soft)
        }
    }
    if(landscape) Row(Modifier.fillMaxSize(),verticalAlignment=Alignment.CenterVertically) {
        stage(Modifier.weight(1f).fillMaxHeight())
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) { controls() }
    } else Column(Modifier.fillMaxSize()) {
        stage(Modifier.weight(1f).fillMaxWidth())
        controls()
    }
}
