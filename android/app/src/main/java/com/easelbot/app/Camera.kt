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

import android.Manifest
import android.content.*
import android.content.pm.PackageManager
import android.graphics.*
import android.net.Uri
import android.provider.MediaStore
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.FileProvider
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.*
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.io.*
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

private fun Context.canScan() = checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED
@Composable fun Scanner(found: (String)->Unit) {
    val context=LocalContext.current
    val owner=LocalLifecycleOwner.current
    var allowed by remember { mutableStateOf(context.canScan()) }
    var failed by remember { mutableStateOf(false) }
    val request=rememberLauncherForActivityResult(RequestPermission()) { allowed=it }
    val current by rememberUpdatedState(found)
    LaunchedEffect(Unit) { if(!allowed) request.launch(Manifest.permission.CAMERA) }
    if(!allowed || failed) {
        Words(if(failed) "The camera isn’t available. Close any other camera app or paste a link instead."
            else "Camera access is only needed to scan the code. You can also go back and paste the link.")
        Gap(12)
        Action(if(failed)"Try again" else "Camera settings") {
            if(failed) failed=false else context.startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:${context.packageName}")))
        }
        androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_RESUME) { allowed=context.canScan() }
        return
    }
    val view=remember { PreviewView(context).apply { implementationMode=PreviewView.ImplementationMode.COMPATIBLE } }
    DisposableEffect(owner,view) {
        val executor=Executors.newSingleThreadExecutor()
        val future=ProcessCameraProvider.getInstance(context)
        val read=AtomicBoolean()
        var active=true
        var bound: ProcessCameraProvider?=null
        val preview=Preview.Builder().build()
        val frames=ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        val decoder=QRCodeReader()
        frames.setAnalyzer(executor) { frame ->
            try {
                if(!read.get()) {
                    val plane=frame.planes[0]
                    val pixels=ByteArray(plane.buffer.remaining())
                    plane.buffer.get(pixels)
                    val source=PlanarYUVLuminanceSource(pixels,plane.rowStride,frame.height,0,0,frame.width,frame.height,false)
                    val code=decoder.decode(BinaryBitmap(HybridBinarizer(source))).text
                    if(read.compareAndSet(false,true)) context.mainExecutor.execute { if(active) current(code) }
                }
            } catch (_: Exception) { /* Wait for a frame with a complete code. */ }
            finally { decoder.reset(); frame.close() }
        }
        future.addListener({
            if(active) try {
                val provider=future.get()
                preview.surfaceProvider=view.surfaceProvider
                provider.bindToLifecycle(owner,CameraSelector.DEFAULT_BACK_CAMERA,preview,frames)
                bound=provider
            } catch (_: Exception) { failed=true }
        },context.mainExecutor)
        onDispose { active=false; frames.clearAnalyzer(); bound?.unbind(preview,frames); executor.shutdown() }
    }
    Box(Modifier.fillMaxWidth(),Alignment.Center) {
    Box(Modifier.widthIn(max=(LocalConfiguration.current.screenHeightDp-196).coerceAtLeast(160).dp).fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(24.dp)).background(Color.Black)) {
        AndroidView({ view },Modifier.fillMaxSize())
        ScanGuide()
    }
    }
}
@Composable fun ScanGuide() {
    Canvas(Modifier.fillMaxSize().padding(42.dp)) {
        repeat(4) { i -> rotate(i*90f) {
            drawLine(Color.White,Offset.Zero,Offset(32.dp.toPx(),0f),4.dp.toPx())
            drawLine(Color.White,Offset.Zero,Offset(0f,32.dp.toPx()),4.dp.toPx())
        } }
    }
}

// Let the system handle photos. If camera access was never granted for QR,
// Android forbids ACTION_IMAGE_CAPTURE. Open the camera, then the picker.
@Composable fun PhotoOptions(close: ()->Unit, picked: (Uri)->Unit) {
    val context=LocalContext.current
    val scope=rememberCoroutineScope()
    var error by remember { mutableStateOf("") }
    var photo by rememberSaveable { mutableStateOf("") }
    val picker=rememberLauncherForActivityResult(PickVisualMedia()) { uri -> if(uri!=null) picked(uri) }
    fun gallery() {
        try { picker.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }
        catch (_: Exception) { error="Couldn’t open your photos. Try again." }
    }
    val camera=rememberLauncherForActivityResult(TakePicture()) { ok -> if(ok) picked(Uri.parse(photo)) }
    val external=rememberLauncherForActivityResult(StartActivityForResult()) { gallery() }
    Sheet("Add a photo",close) {
        Option("Camera",if(context.canScan()) "" else "Take a photo, then select it when you return.",Mark.Camera) {
            scope.launch(Dispatchers.Main.immediate) {
                try {
                    if(context.canScan()) {
                        val uri=withContext(Dispatchers.IO) {
                            val dir=File(context.cacheDir,"photos").apply { mkdirs() }
                            FileProvider.getUriForFile(context,context.packageName+".photos",File(dir,"capture.jpg"))
                        }
                        photo=uri.toString()
                        camera.launch(uri)
                    } else external.launch(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))
                } catch (_: Exception) { error="No camera available. Choose a photo instead." }
            }
        }
        Option("Photo library",icon=Mark.Picture) { gallery() }
        if(error.isNotEmpty()) Words(error,color=c.accent)
    }
}
suspend fun photoBytes(context: Context, uri: Uri) = withContext(Dispatchers.IO) {
    try {
        check(uri.scheme=="content")
        val source=ImageDecoder.createSource(context.contentResolver,uri)
        val photo=ImageDecoder.decodeBitmap(source) { decoder,info,_ ->
            val size=info.size
            val ratio=2048.0/maxOf(size.width,size.height)
            if(ratio<1) decoder.setTargetSize(maxOf(1,(size.width*ratio).toInt()),maxOf(1,(size.height*ratio).toInt()))
            decoder.allocator=ImageDecoder.ALLOCATOR_SOFTWARE
        }
        ByteArrayOutputStream().use { bytes ->
            check(photo.compress(Bitmap.CompressFormat.JPEG,90,bytes))
            bytes.toByteArray()
        }
    } finally {
        if(uri.authority==context.packageName+".photos") File(context.cacheDir,"photos/capture.jpg").delete()
    }
}
