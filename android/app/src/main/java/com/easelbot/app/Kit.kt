@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
package com.easelbot.app

import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.foundation.interaction.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo

val pencil = Color(0xffff4b33)
class Palette(val dark: Boolean) {
    val bg = if (dark) Color(0xff111213) else Color(0xfffaf9f6)
    val side = if (dark) Color(0xff252729) else Color(0xffeeede8)
    val panel = if (dark) Color(0xff1b1d1e) else Color.White
    val dot = if (dark) Color(0xff26282a) else Color(0xffd0cec6)
    val ink = if (dark) Color(0xfff1f2f2) else Color(0xff222220)
    val soft = if (dark) Color(0xff9da3a6) else Color(0xff61666a)
    val line = if (dark) Color(0xff2b2e30) else Color(0xffe1dfd9)
    val accent = if (dark) Color(0xffff8573) else Color(0xffc62a14)
    val green = if (dark) Color(0xff73d69a) else Color(0xff197045)
}
private val LocalPalette = staticCompositionLocalOf { Palette(false) }
val c: Palette @Composable get() = LocalPalette.current
val face = FontFamily(*listOf(400,500,600,700).map { weight ->
    Font(R.font.instrument,FontWeight(weight),variationSettings=FontVariation.Settings(FontVariation.weight(weight)))
}.toTypedArray())

@Composable fun Theme(dark: Boolean, body: @Composable () -> Unit) {
    val colors = remember(dark) { Palette(dark) }
    CompositionLocalProvider(LocalPalette provides colors) {
        MaterialTheme(colorScheme=(if (dark) darkColorScheme() else lightColorScheme()).copy(
            surface=c.panel,background=c.bg,onSurface=c.ink,primary=c.ink,onPrimary=c.panel,outline=c.line,secondary=c.ink,secondaryContainer=c.side,surfaceVariant=c.side,onSurfaceVariant=c.soft,surfaceTint=c.panel),
            content=body)
    }
}

val windowWidthDp: Int @Composable get() = with(LocalDensity.current) {
    LocalWindowInfo.current.containerSize.width.toDp().value.toInt()
}
val windowHeightDp: Int @Composable get() = with(LocalDensity.current) {
    LocalWindowInfo.current.containerSize.height.toDp().value.toInt()
}

val gutter=16.dp
val tileShape=RoundedCornerShape(12.dp)
val panelShape=RoundedCornerShape(16.dp)

// Caption, label, body, heading, section, display.
fun style(requested: Int, weight: Int, color: Color): TextStyle {
    val size=when {
        requested<=14 -> 14
        requested<=16 -> 16
        requested<=18 -> 17
        requested<=21 -> 20
        requested<=27 -> 24
        else -> 32
    }
    return TextStyle(
        fontFamily=face,fontSize=size.sp,fontWeight=FontWeight(weight),color=color,
        lineHeight=(size*if (size>=24) 1.13 else 1.34).sp,
        letterSpacing=(if(size>=28) -1.2 else if(size>=18) -.45 else -.12).sp
    )
}
@Composable fun Words(text: String, size: Int=16, weight: Int=400, color: Color=c.ink,
                      mod: Modifier=Modifier, lines: Int=Int.MAX_VALUE, center: Boolean=false) {
    BasicText(text,mod,style(size,weight,color).copy(textAlign=if(center) TextAlign.Center else TextAlign.Start),
        maxLines=lines,overflow=TextOverflow.Ellipsis)
}
@Composable fun Gap(n: Int) = Spacer(Modifier.size(n.dp))
@Composable fun Bot(size: Int=34) = Image(painterResource(R.drawable.bot),null,Modifier.size(size.dp))
@Composable fun Modifier.paper(): Modifier {
    val dot=c.dot
    return background(c.bg).drawWithCache {
        val gap=22.dp.toPx()
        val area=size; val dots=buildList<Offset> {
            var y=gap/2
            while(y<area.height) {
                var x=gap/2
                while(x<area.width) { add(Offset(x,y)); x+=gap }
                y+=gap
            }
        }
        onDrawBehind { drawPoints(dots,PointMode.Points,dot,2.dp.toPx(),StrokeCap.Round) }
    }
}

enum class Mark(val data: String) {
    Grid("M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z"),
    People("M13 8A4 4 0 1 1 5 8A4 4 0 1 1 13 8M2 20Q2 14 9 14Q16 14 16 20M17 5Q22 8 17 11M19 15Q22 16 22 20"),
    Pencil("M4 16L16 4Q18 2 20 4Q22 6 20 8L8 20L3 21ZM14 6L18 10M4 16L8 20"),
    Undo("M9 5L3 11L9 17M3 11H14Q21 11 21 19"),
    Play("M6 3L21 12L6 21Z"),
    Pause("M8 4V20M16 4V20"),
    Pin("M9 3H15L14 10L18 14H6L10 10ZM12 14V22"),
    Phone("M8 2H16Q18 2 18 4V20Q18 22 16 22H8Q6 22 6 20V4Q6 2 8 2M11 19H13"),
    Back("M20 12H4M11 5L4 12L11 19"),
    Next("M9 6L15 12L9 18"),
    Down("M6 9L12 15L18 9"),
    Up("M12 20V4M5 11L12 4L19 11"),
    Plus("M4 12H20M12 4V20"),
    Close("M5 5L19 19M5 19L19 5"),
    Check("M4 12L9 17L20 6"),
    Stop("M6 6H18V18H6Z"),
    Search("M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21"),
    Screen("M5 4H19Q22 4 22 7V15Q22 17 19 17H5Q2 17 2 15V7Q2 4 5 4M12 17V21M8 21H16"),
    Settings("M3 7H6M12 7H21M3 17H12M18 17H21M12 7A3 3 0 1 1 6 7A3 3 0 1 1 12 7M18 17A3 3 0 1 1 12 17A3 3 0 1 1 18 17"),
    Scan("M3 8V5Q3 3 5 3H8M16 3H19Q21 3 21 5V8M21 16V19Q21 21 19 21H16M8 21H5Q3 21 3 19V16M7 7H10V10H7ZM14 7H17V10H14ZM7 14H10V17H7ZM14 14H17V17"),
    Camera("M5 7H7L9 4H15L17 7H19Q22 7 22 10V17Q22 20 19 20H5Q2 20 2 17V10Q2 7 5 7M16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13"),
    Picture("M6 3H18Q21 3 21 6V18Q21 21 18 21H6Q3 21 3 18V6Q3 3 6 3M3 16L9 10L14 15L17 12L21 16M15 8H16"),
    File("M6 2H14L20 8V20Q20 22 18 22H6Q4 22 4 20V4Q4 2 6 2M14 2V8H20M8 13H16M8 17H13"),
    Expand("M4 10V4H10M14 4H20V10M4 14V20H10M14 20H20V14"),
    Layers("M2 8L12 3L22 8L12 13ZM2 12L12 17L22 12M2 16L12 21L22 16"),
    Refresh("M21 4V10H15M21 10Q18 2 10 4A8 8 0 1 0 20 16"),
    Message("M6 4H18Q21 4 21 7V15Q21 18 18 18H10L4 22V18Q3 17 3 15V7Q3 4 6 4M8 9H16M8 13H13"),
    Alert("M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V13M12 16V16.3"),
    Clock("M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L16 14"),
    Link("M9 15L15 9M7 11L5 13A4.25 4.25 0 0 0 11 19L13 17M11 7L13 5A4.25 4.25 0 0 1 19 11L17 13")
}
@Composable fun Iconic(mark: Mark, color: Color=c.ink, size: Int=22) {
    val path=remember(mark) { PathParser().parsePathString(mark.data).toPath() }
    Canvas(Modifier.size(size.dp)) {
        scale(this.size.width/24f,pivot=Offset.Zero) {
            if (mark==Mark.Stop) drawPath(path,color)
            else drawPath(path,color,style=Stroke(1.85f,cap=StrokeCap.Round,join=StrokeJoin.Round))
        }
    }
}
@Composable fun Tap(mark: Mark, label: String, bg: Color=Color.Transparent, tint: Color=c.ink,
                    enabled: Boolean=true, action: () -> Unit) {
    val interactions=remember { MutableInteractionSource() }
    val focused by interactions.collectIsFocusedAsState()
    Box(Modifier.size(48.dp).alpha(if(enabled) 1f else .55f).clip(CircleShape).background(bg)
        .then(if(focused) Modifier.border(2.dp,c.soft,CircleShape) else Modifier)
        .semantics { contentDescription=label }.clickable(interactionSource=interactions,indication=LocalIndication.current,enabled=enabled,role=Role.Button,onClick=action),Alignment.Center) {
        Iconic(mark,tint)
    }
}
@Composable fun Action(text: String, modifier: Modifier=Modifier, mark: Mark?=null,
                       primary: Boolean=true, enabled: Boolean=true, action: () -> Unit) {
    val ink=if(!enabled) c.soft else if(primary) c.panel else c.ink
    Row(modifier.fillMaxWidth().clip(panelShape).background(if(!enabled) c.line else if(primary) c.ink else c.panel)
        .clickable(enabled=enabled,role=Role.Button,onClick=action).heightIn(min=52.dp).padding(horizontal=16.dp,vertical=12.dp),
        horizontalArrangement=Arrangement.Center, verticalAlignment=Alignment.CenterVertically) {
        if (mark!=null) { Iconic(mark,ink,21); Gap(8) }
        Words(text,17,600,ink,center=true)
    }
}
@Composable fun Field(value: String, hint: String, modifier: Modifier=Modifier, password: Boolean=false,
                      multiline: Boolean=false, maximumLines: Int=4, edit: (String)->Unit) {
    var focused by remember { mutableStateOf(false) }
    BasicTextField(value,edit,modifier.onFocusChanged { focused=it.isFocused }
        .then(if(focused) Modifier.border(1.dp,c.soft,tileShape) else Modifier).fillMaxWidth().heightIn(min=48.dp).semantics { contentDescription=hint },
        textStyle=style(17,400,c.ink),cursorBrush=SolidColor(c.ink), singleLine=!multiline,maxLines=if(multiline) maximumLines else 1,
        keyboardOptions=KeyboardOptions(keyboardType=if(password) KeyboardType.Password else KeyboardType.Text),
        visualTransformation=if(password) PasswordVisualTransformation() else VisualTransformation.None,
        decorationBox={ input ->
            Box(Modifier.padding(horizontal=12.dp,vertical=8.dp),contentAlignment=Alignment.CenterStart) {
                if(value.isEmpty()) Words(hint,17,color=c.soft,lines=if(multiline) 2 else 1)
                input()
            }
        })
}
@Composable fun Header(title: String, back: (()->Unit)?=null, end: @Composable RowScope.()->Unit={}) {
    Row(Modifier.fillMaxWidth().padding(horizontal=8.dp,vertical=4.dp).heightIn(min=48.dp),
        verticalAlignment=Alignment.CenterVertically) {
        if(back!=null) { Tap(Mark.Back,"Back",action=back); Gap(4) } else Gap(8)
        Words(title,if(back==null) 32 else 20,650,mod=Modifier.weight(1f).semantics { heading() },lines=2)
        end()
    }
}
@Composable fun Option(label: String, description: String="", icon: Mark?=null, checked: Boolean?=null,
                      action: ()->Unit) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if(checked==true)c.bg else Color.Transparent)
        .semantics { if(checked!=null) selected=checked }.clickable(role=Role.Button,onClick=action)
        .heightIn(min=56.dp).padding(12.dp,12.dp), verticalAlignment=Alignment.CenterVertically) {
        if(icon!=null) { Iconic(icon); Gap(12) }
        Column(Modifier.weight(1f)) {
            Words(label,17,550)
            if(description.isNotEmpty()) Words(description,14,color=c.soft)
        }
        when(checked) {
            true -> Iconic(Mark.Check,c.ink)
            false -> Box(Modifier.size(18.dp).border(1.dp,c.soft,CircleShape))
            null -> Iconic(Mark.Next,c.soft,18)
        }
    }
}
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Sheet(title: String, close: ()->Unit, footer: (@Composable ColumnScope.()->Unit)?=null, content: @Composable ColumnScope.()->Unit) {
    val state=rememberModalBottomSheetState(skipPartiallyExpanded=true)
    val tallest=(windowHeightDp*.88f).dp
    ModalBottomSheet(onDismissRequest=close,sheetState=state,
        containerColor=c.panel,dragHandle=null,shape=RoundedCornerShape(topStart=24.dp,topEnd=24.dp)) {
        Column(Modifier.fillMaxWidth().heightIn(max=tallest).imePadding().padding(16.dp,12.dp,16.dp,16.dp)) {
            Box(Modifier.align(Alignment.CenterHorizontally).size(32.dp,4.dp).background(c.line,CircleShape))
            Row(verticalAlignment=Alignment.CenterVertically) {
                Words(title,24,650,mod=Modifier.weight(1f).semantics { heading() },lines=2)
                Tap(Mark.Close,"Close",action=close)
            }
            Gap(8)
            Column(Modifier.fillMaxWidth().weight(1f,fill=false).verticalScroll(rememberScrollState())) {
                content()
            }
            footer?.invoke(this)
        }
    }
}
@Composable fun Notice(title: String, message: String, mark: Mark=Mark.Alert, busy: Boolean=false,
                       button: String?=null, retry: ()->Unit={}) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(gutter),
        horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center) {
        Box(Modifier.size(64.dp).background(c.panel,CircleShape),Alignment.Center) {
            if(busy) CircularProgressIndicator(Modifier.size(24.dp),color=c.ink,strokeWidth=2.dp)
            else Iconic(mark,c.ink,28)
        }
        Gap(16)
        Words(title,25,620,center=true)
        Gap(8)
        Words(message,16,color=c.soft,center=true)
        if(button!=null) { Gap(24); Action(button,Modifier,action=retry) }
    }
}
