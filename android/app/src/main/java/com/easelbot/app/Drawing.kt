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
import android.graphics.Paint
import android.graphics.RectF
import androidx.compose.foundation.gestures.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.input.pointer.*
import androidx.compose.ui.layout.ContentScale
import java.io.ByteArrayOutputStream

data class Ink(val bytes: ByteArray,val crop: Bitmap,val about: String)
fun markPage(page: Bitmap, strokes: List<List<Offset>>, width: Float): Ink {
    val result=page.copy(Bitmap.Config.ARGB_8888,true)
    val target=android.graphics.Canvas(result)
    val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color=pencil.toArgb(); style=Paint.Style.STROKE; strokeWidth=width
        strokeCap=Paint.Cap.ROUND; strokeJoin=Paint.Join.ROUND
    }
    val path=android.graphics.Path()
    for(stroke in strokes) stroke.forEachIndexed { i,p ->
        if(i==0) path.moveTo(p.x,p.y) else path.lineTo(p.x,p.y)
    }
    target.drawPath(path,paint)
    val bounds=RectF()
    @Suppress("DEPRECATION") path.computeBounds(bounds,true)
    val x=(100*bounds.centerX()/page.width).toInt()
    val y=(100*bounds.centerY()/page.height).toInt()
    bounds.inset(-4*width,-4*width)
    require(bounds.intersect(0f,0f,page.width.toFloat(),page.height.toFloat()))
    val part=Bitmap.createBitmap(result,bounds.left.toInt(),bounds.top.toInt(),bounds.width().toInt().coerceAtLeast(1),bounds.height().toInt().coerceAtLeast(1))
    val ratio=minOf(1f,200f/maxOf(part.width,part.height))
    val thumb=Bitmap.createScaledBitmap(part,maxOf(1,(part.width*ratio).toInt()),maxOf(1,(part.height*ratio).toInt()),true)
    val bytes=ByteArrayOutputStream().use { check(result.compress(Bitmap.CompressFormat.JPEG,92,it)); it.toByteArray() }
    return Ink(bytes,thumb,"The area marked in red on the attached picture, $x% from the left and $y% from the top")
}

@Composable fun DrawSurface(page: Bitmap,dispatcher: CoroutineDispatcher, strokes: androidx.compose.runtime.snapshots.SnapshotStateList<List<Offset>>, onMark: (Ink?)->Unit) {
    val view=LocalView.current
    val path=remember { Path() }
    var version by remember { mutableIntStateOf(0) }
    val density=LocalDensity.current
    val width=with(density) { 3.dp.toPx() }
    LaunchedEffect(strokes.size) {
        val paths=strokes.toList()
        if(paths.isEmpty()) onMark(null)
        else {
            val ink=withContext(dispatcher) { markPage(page,paths,width) }
            onMark(ink)
        }
    }
    Box(Modifier.fillMaxSize().background(c.side),Alignment.Center) {
        Box(Modifier.aspectRatio(page.width.toFloat()/page.height)) {
            Image(page.asImageBitmap(),"Circle the part to change",Modifier.fillMaxSize(),contentScale=ContentScale.FillBounds)
            Canvas(Modifier.fillMaxSize().pointerInput(page) {
                awaitEachGesture {
                    val down=awaitFirstDown()
                    down.consume()
                    val scale=page.width.toFloat()/size.width
                    val points=mutableListOf(down.position*scale)
                    path.reset()
                    path.moveTo(points.first().x,points.first().y)
                    val finished=drag(down.id) { p ->
                        p.consume()
                        val pt=Offset(p.position.x.coerceIn(0f,size.width.toFloat()),p.position.y.coerceIn(0f,size.height.toFloat()))*scale
                        points.add(pt); path.lineTo(pt.x,pt.y); version++
                    }
                    path.reset(); version++
                    if(finished && points.size>2) {
                        view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                        onMark(null)
                        strokes.add(points)
                    }
                }
            }) {
                val scale=size.width/page.width
                scale(scale,scale,Offset.Zero) {
                    val style=Stroke(width,cap=StrokeCap.Round,join=StrokeJoin.Round)
                    val finished=strokes.map { points ->
                        Path().apply {
                            points.forEachIndexed { i,p -> if(i==0) moveTo(p.x,p.y) else lineTo(p.x,p.y) }
                        }
                    }
                    if(finished.isNotEmpty()) {
                        val area=finished.reduce { a,b -> Path.combine(PathOperation.Union,a,b) }
                        clipPath(area,ClipOp.Difference) {
                            drawRect(Color.Black.copy(alpha=.36f),size=androidx.compose.ui.geometry.Size(page.width.toFloat(),page.height.toFloat()))
                        }
                    }
                    finished.forEach { drawPath(it,pencil,style=style) }
                    @Suppress("UNUSED_EXPRESSION") version
                    drawPath(path,pencil,style=style)
                }
            }
        }
    }
}
