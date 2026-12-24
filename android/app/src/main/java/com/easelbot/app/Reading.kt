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

import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.geometry.Offset

private val inline = Regex("""\*\*(.+?)\*\*|__(.+?)__|\*([^*]+)\*|\x60([^\x60]+)\x60|\[([^]]+)]\(([^)]+)\)|~~(.+?)~~""")
private fun styled(line: String, color: Color) = buildAnnotatedString {
    var start=0
    for(m in inline.findAll(line)) {
        append(line.substring(start,m.range.first))
        val k=(1..7).first { m.groups[it]!=null }
        val span=when(k) {
            1,2 -> SpanStyle(fontWeight=FontWeight.Bold)
            3 -> SpanStyle(fontStyle=FontStyle.Italic)
            4 -> SpanStyle(fontFamily=FontFamily.Monospace,background=color)
            5 -> SpanStyle(textDecoration=TextDecoration.Underline)
            else -> SpanStyle(textDecoration=TextDecoration.LineThrough)
        }
        withStyle(span) {
            append(m.groupValues[k])
            if(k==5) runCatching { java.net.URI(m.groupValues[6]).host }.getOrNull()?.let { append(" ($it)") }
        }
        start=m.range.last+1
    }
    append(line.substring(start))
}
private val heading = Regex("^#{1,6} +")
private val bullet = Regex("""^([-+*]|\d+\.)\s+""")
@Composable fun Reading(text: String, preview: Boolean=false) {
    val lines=remember(text,preview) { text.lines().let { if(preview) it.take(7) else it } }
    SelectionContainer {
        Column {
            var fenced=false
            var showCode=false
            for(raw in lines) {
                val line=raw.trim()
                if(line.startsWith("```")) {
                    fenced=!fenced
                    if(fenced && !preview) {
                        var revealed by rememberSaveable { mutableStateOf(false) }
                        Chip(if(revealed) "Hide code" else "Show code") { revealed=!revealed }
                        showCode=revealed
                    }
                    continue
                }
                if(fenced) { if(showCode) CodeLine(raw); continue }
                when {
                    line.isBlank() -> Gap(8)
                    line=="---" -> HorizontalDivider(color=c.line)
                    else -> {
                        val title=heading.find(line)
                        val point=bullet.find(line)?.value
                        val quote=line.startsWith("> ")
                        val bg=c.line
                        val value=line.removePrefix(title?.value ?: point ?: if(quote) "> " else "")
                        Row(Modifier.padding(vertical=if(title!=null) 4.dp else 0.dp)) {
                            if(point!=null) Words(if(point.first().isDigit()) point else "•  ",17,600)
                            if(quote) { Words("│",17,600,c.soft); Gap(8) }
                            BasicText(remember(value,bg) { styled(value,bg) },style=style(
                                if(title==null) 17 else if(title.value.length<=2) 24 else 20,
                                if(title==null) 400 else 650,if(quote) c.soft else c.ink).let {
                                    if(title==null) it.copy(lineHeight=25.sp) else it
                                },maxLines=if(preview) 3 else Int.MAX_VALUE)
                        }
                    }
                }
            }
        }
    }
}
@Composable fun CodeLine(text: String) {
    BasicText(text,style=style(14,400,c.ink).copy(fontFamily=FontFamily.Monospace,lineHeight=21.sp))
}
@Composable fun Document(paper: Paper, modifier: Modifier, preview: Boolean=true) {
    BoxWithConstraints(modifier.clipToBounds().background(c.panel)) {
        // A thumbnail has its own typesetting scale. The open document respects system text size.
        val system=LocalDensity.current
        val scale=(maxWidth/320.dp).coerceIn(.25f,1f)
        val density=if(preview) Density(system.density*scale,1f) else system
        CompositionLocalProvider(LocalDensity provides density) {
            Column(Modifier.padding(gutter)) {
                if(paper.ran) {
                    Words("Program output",14,600,c.soft)
                    Gap(12)
                    CodeLine(if(preview) paper.text.take(500) else paper.text)
                } else Reading(paper.text,preview)
            }
        }
    }
}
fun Board.page()=paper ?: Paper(false,latest?.reply?.ifBlank { null } ?: latest?.prompt ?: title)

@Composable fun Cover(session: Session, b: Board, modifier: Modifier, shot: String?=b.shot) {
    if(shot!=null) Shot(session,shot,b.title,modifier)
    else Document(b.page(),modifier.border(1.dp,c.line,RoundedCornerShape(12.dp)))
}

private val colors=listOf(0xfff0c373,0xff93cfbf,0xffa3c3ed,0xffc3d892,0xfff1ab84,0xffdad2c3)
@Composable fun Face(name: String, size: Int=28) {
    val seed=name.hashCode().mod(colors.size)
    val border=c.bg
    Canvas(Modifier.size(size.dp).semantics { contentDescription=name }) {
        val r=this.size.width/2
        val ink=Color(0xff212320)
        drawCircle(Color(colors[seed]))
        drawCircle(border,style=androidx.compose.ui.graphics.drawscope.Stroke(2.dp.toPx()))
        for(i in listOf(-1,1)) {
            val eye=center+Offset(i*r*.29f,-r*.08f)
            drawLine(ink,eye,eye+Offset(0f,.17f*r),.14f*r,StrokeCap.Round)
        }
        if(seed%2==0) drawLine(ink,center+Offset(-r*.15f,r*.39f),center+Offset(r*.15f,r*.36f),r*.09f,StrokeCap.Round)
        else drawLine(ink,center+Offset(-r*.36f,-r*.34f),center+Offset(-r*.17f,-r*.40f),r*.1f,StrokeCap.Round)
    }
}
@Composable fun Chip(label: String, picked: Boolean=false, icon: Mark?=null, click: ()->Unit) {
    val ink=if(picked)c.panel else c.ink
    Row(Modifier.sizeIn(minWidth=48.dp,minHeight=48.dp).semantics { selected=picked }.clickable(onClick=click).padding(vertical=4.dp)
        .background(if(picked)c.ink else c.side,RoundedCornerShape(12.dp)).padding(horizontal=12.dp,vertical=8.dp),
        verticalAlignment=Alignment.CenterVertically) {
        if(icon!=null) { Iconic(icon,ink,16); Gap(8) }
        Words(label,15,550,ink,lines=1)
    }
}
