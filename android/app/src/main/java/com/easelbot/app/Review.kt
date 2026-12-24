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

fun permissionTitle(action: String) = when (action) {
    "bash","shell" -> "Run a command on your computer?"
    "edit","write" -> "Change a file?"
    "read" -> "Read a file?"
    "external_directory" -> "Open a folder outside this project?"
    "webfetch" -> "Visit a website?"
    "websearch" -> "Search the web?"
    "program" -> "Start a program?"
    else -> "Allow this action?"
}

@Composable fun Review(session: Session, board: Board, ask: Obj, project: String=board.title, close: ()->Unit) {
    val scope=rememberCoroutineScope()
    val view=LocalView.current
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    fun answer(body: Obj) {
        if(sending) return
        sending=true
        scope.launch(Dispatchers.Main.immediate) {
            try {
                session.answer(board,ask,body)
                view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                close()
            } catch (e: Exception) { sending=false; error=e.explain() }
        }
    }
    val action=ask.s("action")
    val technical=action !in listOf("edit","write","read","external_directory","webfetch","websearch") ||
        ask.words("resources").any { it.plain()!=it }
    var details by remember(ask) { mutableStateOf(!technical) }
    val footer: (@Composable ColumnScope.()->Unit)?=if(ask.s("kind")=="permission") ({
        Gap(8)
        Action("Allow once",enabled=details && !sending && action.isNotBlank() && ask.words("resources").isNotEmpty()) {
            answer(buildJsonObject { put("decision","once") })
        }
        Action("Don’t allow",primary=false,enabled=!sending) { answer(buildJsonObject { put("decision","reject") }) }
    }) else null
    Sheet(project,close,footer) {
        Column(Modifier.fillMaxWidth()) {
            when(ask.s("kind")) {
                "permission" -> {
                    Words(permissionTitle(action),22,600); Gap(12)
                    Words(ask.s("message").plain().ifBlank { "Review what this will affect before allowing it." },color=c.soft)
                    if(technical) TextAction(if(details)"Hide details" else "Review details") { details=!details }
                    if(details) {
                        Gap(12)
                        Words(ask.words("resources").joinToString("\n").ifBlank { action },15,550,
                            // A long command scrolls in its own box, so both answers stay in view under it.
                            mod=Modifier.fillMaxWidth().heightIn(max=260.dp).background(c.side,tileShape).verticalScroll(rememberScrollState()).padding(12.dp))
                    }

                }
                "form" -> {
                    Words(ask.s("title").plain().ifBlank { "Your answer" },22,600)
                    val fields=ask.list("fields").filterNot { it.flag("hidden") }
                    val values=remember { mutableStateMapOf<String,JsonElement>() }
                    var complete=fields.isNotEmpty()
                    fields.forEach { field ->
                        val key=field.s("key")
                        val type=field.s("type")
                        val label=field.s("description").ifEmpty { field.s("title") }.plain().ifEmpty { "Your answer" }
                        val options=field.list("options")
                        val many=type=="multiselect"
                        Gap(16)
                        Words(label,16,500,c.soft)
                        if(key.isBlank() || type=="external") {
                            complete=false
                            Words("Finish this question on the computer.")
                        } else if(type=="boolean") {
                            Option("Yes",checked=values[key]==JsonPrimitive(true)) { values[key]=JsonPrimitive(true) }
                            Option("No",checked=values[key]==JsonPrimitive(false)) { values[key]=JsonPrimitive(false) }
                        } else {
                            var custom by remember(key) { mutableStateOf("") }
                            val selected=(values[key] as? JsonArray).orEmpty()
                            for(o in options) {
                                val value=o.s("value").ifEmpty { o.s("label") }
                                val item=JsonPrimitive(value)
                                val checked=if(many) item in selected else values[key]==item
                                Option(o.s("label").ifEmpty { value }.plain(),o.s("description").plain(),checked=checked) {
                                    if(many) values[key]=JsonArray(if(checked) selected-item else selected+item)
                                    else { custom=""; values[key]=item }
                                }
                            }
                            if(options.isEmpty() || field["custom"]!=JsonPrimitive(false)) {
                                Gap(6)
                                Field(custom,if(options.isEmpty()) "Your answer" else "Something else",Modifier.background(c.side,tileShape)) { input ->
                                    val old=custom
                                    custom=input
                                    val newValue=when {
                                        many -> JsonArray(selected-JsonPrimitive(old)+if(input.isBlank()) emptyList() else listOf(JsonPrimitive(input)))
                                        input.isBlank() -> null
                                        type=="integer" -> input.toLongOrNull()?.let { JsonPrimitive(it) }
                                        type=="number" -> input.toDoubleOrNull()?.takeIf { it.isFinite() }?.let { JsonPrimitive(it) }
                                        else -> JsonPrimitive(input)
                                    }
                                    if(newValue==null) values.remove(key) else values[key]=newValue
                                }
                                if(custom.isNotBlank() && key !in values) { Words("Enter a number.",color=c.accent); complete=false }
                            }
                        }
                        if(field.flag("required") && (key !in values || values[key]==JsonArray(emptyList()))) complete=false
                    }
                    Gap(16)
                    Action("Send answer",enabled=!sending && complete && values.any { it.value!=JsonArray(emptyList()) }) {
                        answer(buildJsonObject { put("answer",Obj(values.toMap())) })
                    }
                    Action("Skip",primary=false,enabled=!sending) { answer(buildJsonObject { put("cancel",true) }) }
                }
                else -> Words("Please answer this question on your computer.")
            }
            if(error.isNotBlank()) Words(error,color=c.accent)
        }
    }
}
