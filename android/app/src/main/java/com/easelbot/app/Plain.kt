package com.easelbot.app

import kotlinx.serialization.json.*
import java.net.URI

fun Obj.time(field: String) = (get(field) as? JsonPrimitive)?.longOrNull ?: 0L

private val markers = Regex("""(?im)^[ \t]*[*_#> ]*(?:(?:stage|now|answer)[*_]*\s*:.*|plan[*_]*\s*:.*[>→].*)$""")
fun String.replyText() = replace(markers,"").replace(Regex("\n{3,}"),"\n\n").trim()
data class Paper(val ran: Boolean, val text: String)
data class Agent(val project: Board, val board: Board?, val name: String, val info: Obj=Obj(emptyMap())) {
    val line get() = when(info.s("state")) {
        "join","mix" -> "Putting its part in the project"
        "in" -> board?.summary?.takeIf { it.isNotBlank() } ?: "Finished its part"
        "clash" -> "Needs help combining changes"
        else -> board?.summary ?: info.s("task").plain()
    }
}
val Board.summary get() = when {
    asks.isNotEmpty() -> asks.first().question()
    working -> line.ifBlank { "Thinking it through" }
    status=="failed" -> error.ifBlank { "Couldn’t finish" }
    status=="stopped" -> "Stopped"
    else -> latest?.reply?.plain().orEmpty().ifBlank { latest?.prompt ?: "Ready to start" }.lineSequence().first()
}
fun Obj.question() = if(s("kind")=="permission") permissionTitle(s("action")) else s("title").plain().ifBlank { "Answer a question" }

fun fileName(path: String): String {
    val n=path.substringAfterLast('/').substringAfterLast('\\')
    val base=n.substringBeforeLast('.').replace(Regex("[-_.]+")," ")
    val ext=n.substringAfterLast('.').lowercase()
    return when {
        ext in setOf("png","jpg","jpeg","webp","gif","svg","avif") -> "a picture"
        ext in setOf("css","scss","less","sass") -> "the look and colours"
        n=="manifest.json" -> "the browser settings"
        base in setOf("package","package lock","tsconfig","vite config") || ext in setOf("ini","toml","yml","yaml","lock") -> "the project settings"
        ext in setOf("htm","html","jsx","tsx","vue","svelte","astro") ->
            if(base.lowercase() in setOf("index","home","page","app","main")) "the home page"
            else if(ext.startsWith("ht")) "the $base page" else "the $base part"
        ext in setOf("js","ts","mjs","cjs","php") -> "how it works"
        ext in setOf("py","rb","go","rs","kt","swift","java","c","cpp","cs","lua","sh") -> if(base=="main") "the main program" else "the “$base” program"
        ext in setOf("txt","md") -> if(base.equals("readme",true)) "the project notes" else "the “$base” notes"
        ext in setOf("json","sql","db","jsonl") -> "the information it uses"
        ext in setOf("csv","tsv") -> "the $base table"
        ext in setOf("pdf","docx","doc","odt") -> "the “$base” document"
        n.isEmpty() -> "a file"
        else -> "“$n”"
    }
}

private val effects = listOf(
    """\b(rm|rmdir|unlink|remove-item|del|rmtree|unlinkSync|rmSync|shred|os\.remove|git clean)\b""" to "Deleted files",
    """\b(kill|killall|pkill|taskkill|stop-process)\b""" to "Stopped a program",
    """\b(sudo|doas|pkexec|runas)\b""" to "Used administrator rights",
    """\b(chmod|chown|icacls|chgrp)\b""" to "Changed who can use some files",
    """\b(git push|\w+ publish|\w+ deploy)\b""" to "Sent the project online",
    """\b(curl|wget)\b.*( -[dFT]|--data|--upload|POST|PUT|PATCH|DELETE)|\b(scp|sftp)\b""" to "Sent information to another computer",
    """\b(drop (table|database)|delete from)\b""" to "Deleted data from a database"
).map { Regex(it.first,RegexOption.IGNORE_CASE) to it.second }
private val script = Regex("""(?:^|[;&|]\s*)(?:python3?|node|ruby|bash|sh|go run)\s+(?:-u\s+)?([\w./-]+)\.(?:py|[cm]?js|ts|rb|sh|go)\b""")
fun action(command: String): String {
    val risks=effects.filter { it.first.containsMatchIn(command) }
    if(risks.isNotEmpty()) return risks.joinToString(" · ") { it.second }
    fun has(words: String)=Regex("\\b($words)\\b").containsMatchIn(command)
    val name=script.find(command)?.groupValues?.get(1)?.substringAfterLast('/')?.replace(Regex("[-_.]+")," ")
    return when {
        has("test|lint|pytest|vitest|jest|check|unittest|rspec") -> "Checked that everything works"
        has("install|npm ci|yarn add") -> "Added ready-made building blocks"
        has("git add|git commit") -> "Saved a checkpoint"
        has("git status|git diff|git log") -> "Checked what has changed so far"
        has("build") -> "Put the finished version together"
        has("ls|cat|grep|rg|find|head|tail|tree|pwd") -> "Looked through the project"
        has("magick|convert|ffmpeg|cwebp") -> "Edited pictures"
        name!=null -> "Tried out “$name”"
        command.startsWith("./") || has("cargo run|go run") -> "Tried out the program"
        else -> "Ran a command on your computer"
    }
}
private fun Obj.paper(label: String): Paper? {
    if(s("state")=="failed") return null
    val ran=s("kind")=="run" && (flag("tried") || get("tried") is JsonArray || get("screen") is JsonArray || label.startsWith("Tried out"))
    val rows=get("screen") as? JsonArray
    val body=when {
        ran && !rows.isNullOrEmpty() -> rows.joinToString("\n") { row ->
            if(row is JsonArray) row.joinToString("") { cell ->
                when(cell) {
                    is JsonObject -> cell.s("text").ifBlank { cell.s("t") }
                    is JsonArray -> cell.firstOrNull().string()
                    else -> cell.string()
                }
            } else row.string()
        }
        ran -> s("out")
        s("kind")=="file" && s("op")!="read" && s("path").substringAfterLast('.').lowercase() in setOf("md","txt","csv") -> s("text")
        else -> ""
    }.replace(Regex("""\x1b\[[\d;?]*[a-zA-Z]"""),"").trim()
    return body.takeIf { it.isNotBlank() && it!="(nothing)" }?.let { Paper(ran,it) }
}
fun Obj.step(): Step {
    val kind=s("kind")
    val op=s("op")
    val site=runCatching { URI(s("url").ifEmpty { s("title") }).host?.removePrefix("www.") }.getOrNull()
        ?.takeUnless { it.startsWith("127.") || it in setOf("localhost","0.0.0.0","[::1]") }
    val title=s("title").plain().take(60)
    val label=when(kind) {
        "file" -> when { op=="read" -> "Read"; op=="write" || flag("made") -> "Made"; else -> "Improved" }+" "+fileName(s("path"))
        "page","web" -> when {
            site!=null -> "Looked at $site"
            kind=="page" -> "Checked the page"
            title.isBlank() -> "Searched the web"
            else -> "Searched the web for “$title”"
        }
        "run" -> action(s("command").ifBlank { title })
        "helper" -> "Asked another agent"
        "look" -> "Looked through the project"
        else -> "Asked " + s("appName").plain().ifBlank { "a connected app" }
    }
    return Step(label,if(site!=null && kind in setOf("page","web")) "site" else kind,image(),
        failed=s("state")=="failed",at=time("at"),path=s("path"),op=op,text=s("text"),old=s("old"),paper=paper(label))
}
fun summaryOf(steps: List<Step>): String {
    val groups=steps.filterNot { it.kind in setOf("given","comment","picture") }.groupBy {
        when { it.kind=="file" && it.op=="read" -> "read"; else -> it.kind }
    }
    return groups.map { (kind,all) ->
        val count=when(kind) { "file","read" -> all.distinctBy { it.path }.size; "site" -> all.distinctBy { it.label }.size; else -> all.size }
        when(kind) {
            "file" -> "Changed $count file"
            "read" -> "Read $count file"
            "site" -> "Looked at $count site"
            "web" -> "Ran $count web search"
            else -> if(count==1) all.first().label else "Took $count step"
        } + if(count==1) "" else if(kind=="web") "es" else "s"
    }.joinToString(", ") { it.replaceFirstChar(Char::lowercase) }.replaceFirstChar(Char::uppercase)
}
