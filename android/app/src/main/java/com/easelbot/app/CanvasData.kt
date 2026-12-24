package com.easelbot.app

import com.easelbot.app.link.*
import kotlinx.serialization.json.*

typealias Obj = JsonObject
fun parse(text: String): Obj? = try {
    Json.parseToJsonElement(text) as? Obj
} catch (_: Exception) { null } catch (_: StackOverflowError) { null }

fun JsonElement?.string() = (this as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
fun Obj.s(key: String) = this[key].string()
fun Obj.flag(key: String) = (this[key] as? JsonPrimitive)?.booleanOrNull == true
fun Obj.obj(key: String) = this[key] as? Obj ?: Obj(emptyMap())
fun Obj.list(key: String) = (this[key] as? JsonArray).orEmpty().filterIsInstance<Obj>()
fun Obj.words(key: String) = (this[key] as? JsonArray).orEmpty().map { it.string() }.filter(String::isNotBlank)
private val shotPattern = Regex("[a-f0-9]{32}")
fun String.picture() = takeIf(shotPattern::matches)
fun String.boardId() = takeIf { it.matches(Regex("[a-f0-9]{16}")) }
fun Obj.image() = s("shot").picture()
private val fenced = Regex("(?s)```.*?(?:```|$)")
private val technical = Regex("""(?i)^\s*(?:[*_# ]*(?:stage|now|plan|answer)[*_]*:|import |const |class |var |let |def |return |function |//|#include|[!$]|(?:npm|git|sudo|curl|bash|python3?)\s|[\[\]{}]|"[^"]+"\s*:)|[{};]|</?\w+|\w+\(.*\)|=>""")
fun String.plain() = take(24000).replace(fenced, "").lineSequence()
    .filterNot(technical::containsMatchIn).joinToString("\n").replace("**","")
    .replace("`","").replace(Regex("""(?m)^#+\s+"""),"")
    .replace(Regex("""\[([^]]+)]\([^)]+\)"""),"$1").trim()

data class Model(val id: String, val provider: String, val name: String, val from: String, val levels: List<String>) {
    val key get() = "$provider/$id"
    fun wire() = buildJsonObject { put("providerID",provider); put("id",id) }
}
fun Obj.modelKey() = s("providerID") + "/" + s("id")
fun models(data: Obj) = data.list("models").filter { it.s("id").isNotBlank() && it.s("providerID").isNotBlank() }
    .distinctBy { it.modelKey() }.map { Model(it.s("id"),it.s("providerID"),it.s("name").ifBlank { it.s("id") },it.s("from"),it.words("levels").distinct()) }

data class Part(val name: String, val state: String)
data class Step(val label: String, val kind: String, val shot: String? = null, val note: String = "", val failed: Boolean = false,
                val at: Long = 0, val path: String = "", val op: String = "", val text: String = "", val old: String = "",
                val paper: Paper? = null)
data class Turn(val id: String, val prompt: String, val reply: String, val steps: List<Step>, val plan: List<Part>, val ai: String,
                val at: Long, val took: Long, val who: String, val frames: List<Step>) {
    val pictures = (steps.filter { it.kind in setOf("page","file","picture") } + frames).mapNotNull { it.shot }.distinct()
}
data class Board(
    val id: String, val title: String, val ai: String, val status: String, val turns: List<Turn>,
    val shot: String?, val line: String, val asks: List<Obj>, val model: String, val level: String,
    val free: Boolean, val comments: List<Step>, val error: String, val updated: Long,
    val raw: Obj, val paper: Paper?
) {
    val helper = raw["helps"]?.let { it != JsonNull && it != JsonPrimitive(false) && it != JsonPrimitive("") } == true
    val pinned = raw.flag("pinned")
    val latest get() = turns.lastOrNull()
    val working get() = status == "working"
    val state get() = when {
        asks.isNotEmpty() -> "Needs you"
        working -> "Working"
        status == "failed" -> "Failed"
        status == "stopped" -> "Stopped"
        turns.isEmpty() -> "Empty"
        else -> "Done"
    }
    val parts get() = latest?.plan.orEmpty()
    val part get() = (parts.indexOfFirst { it.state=="now" }.takeIf { it >= 0 }
        ?: parts.count { it.state=="done" }).plus(1).coerceAtMost(parts.size)
}

fun Role.mayAsk(board: Board?) = this == Role.OWN || this == Role.ASK && board != null && !board.free
fun Role.mayStop() = this == Role.OWN || this == Role.ASK
fun Role.mayAnswer() = this == Role.OWN
fun Role.commentsOnly(board: Board) = this != Role.WATCH && !mayAsk(board)

private fun Obj.turn(frames: List<Step>): Turn {
    val plan = list("plan")
    val todo = list("todo")
    val useTodo = todo.size>1 && (plan.size<2 || todo.any { it.s("state")=="done" } && plan.none { it.s("state")=="done" })
    val parts = (if (useTodo) todo else plan).mapNotNull {
        it.s("text").plain().takeIf(String::isNotBlank)?.let { text -> Part(text,it.s("state")) }
    }
    val steps = buildList {
        for (p in list("gave")) add(Step(p.s("name").plain().ifBlank { "Attachment" },"given",p.image(),at=time("at")))
        for (card in list("trail")) {
            add(card.step())
            for (p in card.list("seen")+card.list("links")) p.image()?.let {
                add(Step(p.s("name").plain().ifBlank { "Reference" },"picture",it,at=card.time("at")))
            }
        }
        for (file in words("files")) if (none { it.path==file })
            add(Step("Changed "+fileName(file),"file",path=file,at=time("at")))
        for (extra in list("added")) {
            for (p in extra.list("gave")) add(Step("Attachment","given",p.image(),at=extra.time("at")))
            add(Step(extra.s("text"),"comment",note=extra.s("answer").ifBlank { extra.s("quick") }.replyText(),at=extra.time("at")))
        }
    }
    return Turn(s("id"),if(flag("shell")) "Run my command" else s("text"),s("reply").replyText(),steps,parts,
        s("ai").plain(),time("at"),time("took"),obj("who").s("name"),frames)
}

private fun Obj.liveLine() = obj("live").s("line").plain().lineSequence().first().take(160)
fun Obj.board(): Board? {
    val id = s("id").boardId() ?: return null
    if (flag("archived") || flag("hidden")) return null
    val kept = list("turns").filterNot { it.flag("gone") || it.flag("undone") }
    val last = kept.lastOrNull()?.s("id")
    val frames = list("frames").groupBy { it.s("turn").ifBlank { last.orEmpty() } }.mapValues { (_,group) ->
        group.flatMap { f -> (f.list("past")+f).mapNotNull { pic ->
            (pic.image() ?: f.s("id").picture())?.let { Step("How it looked","page",it,at=pic.time("at")) }
        } }
    }
    val turns = kept.map { it.turn(frames[it.s("id")].orEmpty()) }
    val result = turns.lastOrNull { it.frames.isNotEmpty() }?.frames?.last()?.shot
        ?: turns.asReversed().firstNotNullOfOrNull { t -> t.steps.lastOrNull { it.shot!=null && it.kind in listOf("file","page") }?.shot }
        ?: if(kept.isEmpty()) frames.values.lastOrNull()?.lastOrNull()?.shot else null
    val papers = turns.asReversed().flatMap { t -> t.steps.asReversed().mapNotNull { it.paper } }
    val items = buildList {
        for (item in list("items")) {
            item.image()?.let { add(Step("Picture","picture",it,at=item.time("at"))) }
            if (item.s("text").isNotBlank()) add(Step("Note","comment",note=item.s("text").plain()))
            for (msg in item.list("talk")) add(Step(msg.obj("by").s("name").plain().ifBlank { "Comment" },"comment",note=msg.s("text").plain()))
        }
    }
    return Board(id,s("title").plain().ifEmpty { "Untitled canvas" },turns.lastOrNull()?.ai.orEmpty()
        .ifBlank { s("by").plain().ifBlank { "AI" } },s("status"),turns,result,liveLine(),list("asks"),
        obj("model").modelKey(),s("think"),s("trust")=="free",items,s("error").plain(),
        time("updated"),this,papers.firstOrNull { it.ran } ?: papers.firstOrNull())
}

data class Library(val boards: List<Board> = emptyList(), val agents: List<Obj> = emptyList(), val role: Role = Role.WATCH, val revoked: Boolean = false,
                   val folders: List<Obj> = emptyList()) {
    val projects = boards.filterNot { it.helper }.sortedWith(compareByDescending<Board> { it.pinned }.thenByDescending { it.updated })
    private val byId = boards.associateBy { it.id }
    fun team(project: Board): List<Agent> {
        val from=project.raw.list("turns").lastOrNull { !it.flag("gone") && !it.flag("undone") && it.obj("by").s("id")!="easelbot" }?.time("at") ?: 0
        val lead=Agent(project, project, project.latest?.who.orEmpty().ifBlank { project.ai })
        return listOf(lead)+project.raw.list("team").filter { h ->
            h.s("state")!="left" && (maxOf(h.time("at"),h.time("when"))>=from ||
                h.s("state") in setOf("start","run","join","mix","clash","failed","stopped"))
        }.map { Agent(project,byId[it.s("board")],it.s("name"),it) }
    }
    fun news(event: Obj, depth: Int = 0): Library {
        if (revoked || depth > 8) return this
        val id = event.s("id")
        return when(event.s("type")) {
            "many" -> event.list("list").fold(this) { state, next -> state.news(next,depth+1) }
            "revoked" -> Library(revoked = true)
            "gone" -> copy(boards=boards.filterNot { it.id==id })
            "folders" -> copy(folders=event.list("folders"))
            "crew" -> copy(agents=event.list("agents").available())
            "board" -> {
                val obj = event.obj("board")
                val board = obj.board()
                val rest = boards.filterNot { it.id==obj.s("id") }
                if (board!=null) copy(boards=(rest+board).sortedByDescending { it.updated })
                else if (obj.flag("archived") || obj.flag("hidden")) copy(boards=rest) else this
            }
            "live" -> copy(boards=boards.map { if (it.id==id && it.working) it.copy(line=event.liveLine(),raw=Obj(it.raw+("live" to event.obj("live")))) else it })
            else -> this
        }
    }
}
private fun List<Obj>.available() = filter { !it.flag("off") && it.s("id").isNotBlank() }
fun snapshot(obj: Obj, place: Role): Library {
    require(obj["boards"] is JsonArray)
    val role = Role.entries.find { it.name.equals(obj.obj("me").s("role"),true) }
    val allowed = when {
        role==null || role==Role.WATCH || place==Role.WATCH -> Role.WATCH
        place==Role.OWN || role==place -> role
        role==Role.OWN -> place
        else -> Role.COMMENT
    }
    return Library(obj.list("boards").mapNotNull { it.board() }.distinctBy { it.id }.sortedByDescending { it.updated },
        obj.list("crew").available(),allowed,folders=obj.list("folders"))
}
