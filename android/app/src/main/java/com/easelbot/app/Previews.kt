package com.easelbot.app

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import kotlin.math.min

@Composable fun ViewPicker(title: String,names: List<String>,chosen: String,close: ()->Unit,select: (String)->Unit) {
    val low=windowHeightDp<600
    val thin=windowWidthDp<440
    Sheet(title,close) {
        val large=LocalDensity.current.fontScale>1.5f
        val count=if(large && thin) 1 else 2
        for(pair in names.chunked(count)) Row(horizontalArrangement=Arrangement.spacedBy(12.dp)) {
            for(name in pair) Column(Modifier.weight(1f).semantics { selected=chosen==name }
                .clickable { select(name) }.padding(bottom=16.dp)) {
                val shape=tileShape
                val ink=c.ink
                val soft=c.soft
                val bg=c.bg
                val paper=c.panel
                Canvas(Modifier.fillMaxWidth().height(if(low) 64.dp else 88.dp)
                    .clip(shape).background(bg).then(if(chosen==name) Modifier.border(1.dp,ink,shape) else Modifier)) {
                    val factor=min(size.width/140f,size.height/78f)
                    translate(center.x-70*factor,center.y-39*factor) {
                        scale(factor,pivot=Offset.Zero) {
                            fun line(x: Int,y: Int,w: Int,tint: Color=soft) =
                                drawLine(tint,Offset(x.toFloat(),y.toFloat()),Offset((x+w).toFloat(),y.toFloat()),1.6f,StrokeCap.Round)
                            fun box(x: Int,y: Int,w: Int,h: Int,tint: Color=ink) {
                                val p=Offset(x.toFloat(),y.toFloat())
                                val s=Size(w.toFloat(),h.toFloat())
                                drawRoundRect(paper,p,s,CornerRadius(3f))
                                drawRoundRect(tint,p,s,CornerRadius(3f),style=Stroke(1.35f))
                            }
                            fun photo(x: Int,y: Int,w: Int,h: Int) {
                                box(x,y,w,h)
                                translate(x.toFloat(),y.toFloat()) {
                                    drawCircle(soft,2.4f,Offset(w*.7f,h*.28f))
                                    drawPath(Path().apply {
                                        moveTo(4f,h-5f); lineTo(w*.34f,h*.42f); lineTo(w*.56f,h*.72f)
                                        lineTo(w*.71f,h*.57f); lineTo(w-4f,h-5f); this.close()
                                    },soft.copy(alpha=.48f))
                                }
                            }
                            when(name) {
                                "Pictures" -> { photo(30,8,80,43); line(30,58,40,ink); line(30,64,60) }
                                "Result" -> { box(18,10,104,58); line(25,18,18); line(26,34,33,ink); line(26,40,25); box(26,51,15,6); photo(68,23,46,36) }
                                "Chat" -> { box(62,9,56,14,soft); line(69,16,40); line(22,31,58,ink); photo(22,38,41,26); line(81,60,35) }
                                "Story" -> { photo(31,8,78,47); line(44,64,64); drawCircle(ink,3f,Offset(65f,64f))
                                    drawPath(Path().apply { moveTo(31f,59f); lineTo(38f,64f); lineTo(31f,69f); this.close() },ink) }
                                "Canvas" -> {
                                    repeat(77) { drawCircle(soft,.7f,Offset(10f+it%11*12,5f+it/11*11)) }
                                    line(39,34,56); photo(12,23,32,22); photo(54,12,66,44); photo(24,49,24,17)
                                }
                                "Garden" -> {
                                    repeat(3) {
                                        val x=30f+it*40
                                        val y=if(it==1) 26f else 40f
                                        drawOval(soft.copy(alpha=.24f),Offset(x-16,y+17),Size(32f,8f))
                                        drawLine(ink,Offset(x,y),Offset(x,y+21),2f)
                                        drawCircle(paper,14f,Offset(x,y-6))
                                        drawCircle(ink,14f,Offset(x,y-6),style=Stroke(1.5f))
                                        drawArc(soft,100f,70f,false,Offset(x-10,y-16),Size(20f,20f),style=Stroke(1.5f))
                                    }
                                }
                                "Calendar" -> {
                                    line(27,10,28,ink)
                                    repeat(35) {
                                        val p=Offset(28f+it%7*14,21f+it/7*11)
                                        if(it==17) drawCircle(ink,5f,p)
                                        drawCircle(if(it==17) paper else soft,1.65f,p)
                                    }
                                }
                                "Board" -> repeat(3) {
                                    val x=12+it*40
                                    line(x,10,21,ink); photo(x,17,34,22); line(x,44,27)
                                    if(it!=1) box(x,51,34,16,soft)
                                }
                                "Timeline","Files","Map" -> {
                                    if(name=="Map") {
                                        drawLine(soft,Offset(34f,18f),Offset(34f,59f),1.5f)
                                        line(34,39,12); line(34,59,12)
                                    }
                                    if(name=="Timeline") drawLine(soft,Offset(33f,18f),Offset(33f,60f),1.4f)
                                    repeat(3) {
                                        val x=if(name=="Map" && it>0) 46 else 28
                                        val y=12+it*20
                                        if(name=="Timeline") drawCircle(ink,4.5f,Offset(33f,y+6f))
                                        else { box(x,y,10,13); line(x+3,y+5,4) }
                                        line(x+18,y+3,if(it==1) 34 else 44,ink); line(x+18,y+9,24)
                                    }
                                }
                            }
                        }
                    }
                }
                Gap(8)
                Row(verticalAlignment=Alignment.CenterVertically) {
                    Words(name,16,600,mod=Modifier.weight(1f))
                    if(chosen==name) Iconic(Mark.Check,size=16)
                }
            }
            if(pair.size<count) Spacer(Modifier.weight(1f))
        }
    }
}

// Small editorial illustrations for the six starter prompts.
@Composable fun StarterArt(index: Int,modifier: Modifier) {
    Canvas(modifier) {
        val bg=listOf(0xffffd6b5,0xffcce0bb,0xffb5d5eb,0xffc0e4db,0xfff6d98f,0xffdedccd)
        drawRect(Color(bg[index]))
        val factor=min(size.width/140f,size.height/90f)
        val ink=Color(0xff243432)
        val cream=Color(0xfffff9e9)
        val red=Color(0xffe65134)
        val sea=Color(0xff286c63)
        translate(center.x-70*factor,center.y-45*factor) {
            scale(factor,pivot=Offset.Zero) {
                fun path(d: String,t: Color)=drawPath(PathParser().parsePathString(d).toPath(),t)
                fun block(x: Int,y: Int,w: Int,h: Int,t: Color,r: Float=2f)=drawRoundRect(t,
                    Offset(x.toFloat(),y.toFloat()),Size(w.toFloat(),h.toFloat()),CornerRadius(r))
                when(index) {
                    0 -> {
                        block(14,15,112,68,cream,5f); block(20,22,16,3,ink)
                        block(24,41,37,6,ink); block(24,50,25,6,ink); block(24,66,18,6,sea)
                        repeat(8) { rotate(it*45f,Offset(94f,49f)) { drawCircle(red,10f,Offset(94f,33f)) } }
                        drawCircle(Color(0xfff9bc39),12f,Offset(94f,49f))
                    }
                    1 -> {
                        block(15,13,110,66,cream,5f); block(15,13,26,66,sea,4f)
                        repeat(3) { block(21,23+it*10,14,2,cream) }
                        block(49,22,33,4,ink)
                        repeat(2) { i ->
                            val x=49+i*37
                            block(x,33,30,27,Color(0xfff4ddae)); drawCircle(if(i==0) red else sea,10f,Offset(x+15f,46f))
                            block(x,65,23,3,ink)
                        }
                    }
                    2 -> {
                        drawCircle(cream,14f,Offset(95f,23f)); block(0,63,140,30,sea)
                        path("M22 90L51 54H80L114 90Z",ink); path("M53 57L58 25H71L76 57Z",cream)
                        block(56,34,17,9,red); block(56,19,17,8,ink); block(60,21,9,4,cream)
                        path("M52 19L64 9L77 19Z",red)
                        repeat(6) { block(it*25,70+it%2*9,13,2,cream) }
                    }
                    3 -> {
                        drawCircle(cream,15f,Offset(90f,30f))
                        path("M0 82L44 23L76 60L101 39L140 83V90H0Z",sea)
                        path("M0 90L43 65L73 80L132 48L140 58V90Z",ink)
                        path("M31 40L44 23L57 38L45 34L40 39Z",cream)
                    }
                    4 -> {
                        block(44,6,52,83,ink,8f); block(47,9,46,77,cream,6f)
                        drawCircle(sea,15f,Offset(70f,41f),style=Stroke(5f))
                        block(57,65,26,6,red)
                    }
                    else -> {
                        block(38,10,64,76,cream); block(47,19,37,5,ink)
                        repeat(4) { block(47,32+it*6,43,2,sea) }
                        path("M50 62L67 68L89 55L72 77Z",red)
                    }
                }
            }
        }
    }
}
