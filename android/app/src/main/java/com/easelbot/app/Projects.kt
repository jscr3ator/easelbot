@file:OptIn(androidx.compose.animation.ExperimentalSharedTransitionApi::class)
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
import com.easelbot.app.link.Role
import kotlinx.coroutines.*
import kotlinx.serialization.json.*

import android.graphics.Bitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.*
import androidx.compose.foundation.lazy.grid.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.window.*
import java.text.DateFormat
import java.util.Date

val LocalShared = staticCompositionLocalOf<SharedTransitionScope?> { null }
val LocalDestination = compositionLocalOf<AnimatedVisibilityScope?> { null }
@Composable fun Modifier.fly(id: String): Modifier {
    if(!android.animation.ValueAnimator.areAnimatorsEnabled()) return this
    val host=LocalShared.current ?: return this
    val screen=LocalDestination.current ?: return this
    return with(host) {
        sharedElement(rememberSharedContentState("picture-$id"),screen,
            boundsTransform={ _,_ -> spring(dampingRatio=1f,stiffness=950f) })
    }
}
@Composable fun Shot(session: Session, id: String, label: String, modifier: Modifier, large: Boolean=false, decodeWidth: Int?=null, open: (()->Unit)?=null) {
    var attempt by remember(id) { mutableIntStateOf(0) }
    var bitmap by remember(session,id) { mutableStateOf<Bitmap?>(null) }
    var failed by remember(session,id) { mutableStateOf(false) }
    BoxWithConstraints(modifier.background(c.bg)
        .then(if(open!=null && !failed) Modifier.clickable(role=androidx.compose.ui.semantics.Role.Button,onClickLabel="Open picture",onClick=open) else Modifier),
        contentAlignment=Alignment.Center) {
        val width=decodeWidth ?: constraints.maxWidth.coerceIn(1,2200)
        LaunchedEffect(session,id,attempt,width) {
            failed=false
            try { bitmap=session.image(id,if(large) maxOf(width,2048) else width) }
            catch(cancel: CancellationException) { throw cancel }
            catch(_: Exception) { failed=true }
        }
        val picture=bitmap
        if(picture!=null) Image(picture.asImageBitmap(),label,Modifier.fillMaxSize(),
            contentScale=if(large) ContentScale.Fit else ContentScale.FillWidth,
            alignment=if(large) Alignment.Center else Alignment.TopCenter)
        else if(failed) Tap(Mark.Refresh,"Retry picture",c.panel) { attempt++ }
        else Box(Modifier.fillMaxSize().background(c.side).testTag("decoding"))
    }
}
fun issue(state: LinkState) = when(state) {
    LinkState.Idle,LinkState.Connecting -> "Connecting" to "Making a secure connection to your computer."
    LinkState.Asleep -> "Connection paused" to "Your computer can keep working. Wake the connection to see what’s new."
    LinkState.Unreachable -> "Computer is off or away" to "Make sure it’s on and Easelbot is open. We’ll keep trying."
    LinkState.Full -> "It’s full right now" to "The Easelbot website or this computer is busy. We’ll try again automatically."
    is LinkState.LimitReached -> "Today’s limit is reached" to "The website reopens at ${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(state.opensAt))}. Work on your computer continues."
    LinkState.WrongComputer -> "Different computer" to "This link belongs to another computer. Nothing was opened. Ask for a new link."
    LinkState.NoAccess -> "Access ended" to "You no longer have access to this computer. Ask for a new link."
    LinkState.Ready -> "Loading projects" to "Getting the latest work from your computer."
}

@Composable fun Connection(room: Room, back: ()->Unit, retry: ()->Unit) {
    val state=room.connection
    val (title,message)=issue(state)
    Column(Modifier.fillMaxSize()) {
        if(room.problem==null && state==LinkState.Ready) {
            ProjectSkeleton(back)
            return@Column
        }
        Header("Computer",back)
        if(room.problem!=null) Notice(if("offline" in room.problem) "You may be offline" else "Couldn’t load projects",
            if("offline" in room.problem) "Check your connection and try again." else room.problem,button="Try again",retry=retry)
        else Notice(title,message,if(state==LinkState.Unreachable) Mark.Screen else Mark.Clock,
            busy=state in listOf(LinkState.Connecting,LinkState.Idle,LinkState.Ready),
            button=when(state) {
                LinkState.Asleep -> "Wake connection"
                LinkState.Unreachable -> "Try again"
                LinkState.Full,LinkState.NoAccess,LinkState.WrongComputer,is LinkState.LimitReached -> "Computers"
                else -> null
            },retry=if(state in listOf(LinkState.Asleep,LinkState.Unreachable)) retry else back)
    }
}

@Composable fun Status(state: String) {
    val color=when(state) {
        "Needs you","Failed" -> c.accent
        "Done" -> c.green
        else -> c.soft
    }
    Row(verticalAlignment=Alignment.CenterVertically) {
        when(state) {
            "Done" -> Iconic(Mark.Check,color,16)
            "Needs you","Failed" -> Iconic(Mark.Alert,color,15)
            else -> Box(Modifier.size(8.dp).background(color,CircleShape))
        }
        Gap(4)
        Words(state,14,600,color)
    }
}
@Composable fun Board.badge(role: Role) = if(asks.isNotEmpty() && !role.mayAnswer()) "Waiting for owner" else state

@Composable private fun ProjectSkeleton(back: ()->Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal=gutter).semantics { contentDescription="Loading projects" }) {
        Row(verticalAlignment=Alignment.CenterVertically) {
            Tap(Mark.Back,"Computers",action=back)
            Box(Modifier.size(116.dp,16.dp).background(c.side,tileShape))
        }
        Words("Projects",32,700)
        Gap(12)
        repeat(2) {
            Box(Modifier.fillMaxWidth().aspectRatio(1.6f).background(c.side,tileShape))
            Gap(12)
            Box(Modifier.size(160.dp,20.dp).background(c.side,tileShape))
            Gap(8)
            Box(Modifier.size(208.dp,16.dp).background(c.side,tileShape))
            Gap(24)
        }
    }
}
