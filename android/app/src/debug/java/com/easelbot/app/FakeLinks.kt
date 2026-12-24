package com.easelbot.app

import android.app.Application
import android.content.Context
import com.easelbot.app.link.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.serialization.json.*
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap


val examples = listOf(
    Place("home","Studio desktop","Sam",Role.OWN,true),
    Place("away","Travel laptop","Sam",Role.OWN,false),
    Place("alex","Alex’s studio","Alex",Role.COMMENT,true),
    Place("jo","Jo’s laptop","Jo",Role.WATCH,true),
    Place("kim","Kim’s desktop","Kim",Role.ASK,true),
    Place("bea","Bea’s studio","Bea",Role.BRING,false)
)
class FakeLinks(private val context: Context): Links {
    override val places=MutableStateFlow<List<Place>>(emptyList())
    override val account=MutableStateFlow<String?>(null)
    private val connections=ConcurrentHashMap<String,FakeComputer>()
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Default)
    override suspend fun signIn(name: String, password: CharArray) {
        delay(350)
        if (password.isEmpty() || name.isBlank()) error("Enter your name and password.")
        account.value="sam@example.com"
        places.value=if (name=="empty") emptyList() else examples
    }
    override suspend fun addLink(text: String): Place {
        delay(250)
        val code=text.trim().lowercase()
        when(code) {
            "used" -> error("That link was already used. Ask for a new one.")
            "incomplete","" -> error("This link is incomplete. Ask for a new one.")
            "offline" -> throw IOException()
        }
        val place=examples.find { it.room==code } ?: when(code) {
            "full","limit","asleep","wrong","revoked","empty","loading","failed","connecting","disconnected" ->
                Place(code,"Demo · "+code.replaceFirstChar(Char::uppercase),"Sam",Role.OWN,true)
            else -> examples.first()
        }
        places.update { listOf(place)+it.filterNot { old -> old.room==place.room } }
        return place
    }
    override fun signOut() {
        places.value=emptyList()
        account.value=null
        scope.coroutineContext.cancelChildren()
        connections.clear()
    }
    override fun remove(room: String) {
        places.update { it.filterNot { p -> p.room==room } }
        connections.remove(room)
    }
    override suspend fun refresh() { delay(250) }
    override fun open(room: String) = connections.getOrPut(room) {
        FakeComputer(context,places.value.first { it.room==room },scope)
    }
    override fun visible(yes: Boolean) { connections.values.forEach { it.visible=yes } }
}

fun sampleId(n: Int) = n.toString(16).padStart(16,'0')
fun samplePic(n: Int) = n.toString(16).padStart(32,'0')
val sampleModels = parse("""{"models":[
 {"id":"sonnet","providerID":"claude-code","name":"Wren Plus","from":"Wren","levels":["low","medium","high"]},
 {"id":"gpt","providerID":"codex","name":"Lark 2","from":"Lark","levels":["low","medium","high"]},
 {"id":"open","providerID":"local","name":"Finch","from":"Finch","levels":[]}],
 "defaultModel":{"id":"sonnet","providerID":"claude-code"}}""")!!
private val agents = parse("""{"crew":[{"id":"designer","name":"Designer","job":"How things look"},
 {"id":"builder","name":"Builder","job":"How things work"},{"id":"checker","name":"Checker","job":"Try it out and find mistakes"}]}""")!!
val request = parse("""{"kind":"form","id":"q1","title":"Which trail should we feature?",
 "fields":[{"key":"trail","type":"select","description":"Choose a walk for the cover.","options":[{"label":"Lake loop","description":"An easy morning by the water"},{"label":"Summit ridge","description":"An all-day climb with a view"}]}]}""")!!
val permission = parse("""{"kind":"permission","id":"p1","action":"read","message":"I need the track list to put the songs in order.","resources":["Music / Rehearsals / Track list.txt"]}""")!!
class FakeComputer(private val context: Context, override val place: Place, private val scope: CoroutineScope): Computer {
    override val state=MutableStateFlow<LinkState>(LinkState.Connecting)
    override val news=MutableSharedFlow<String>(extraBufferCapacity=32)
    private val boards=ConcurrentHashMap<String,Obj>()
    private val photos=ConcurrentHashMap<String,ByteArray>()
    private val jobs=ConcurrentHashMap<String,Job>()
    @Volatile var visible=true
    private var failed=false
    init {
        scope.launch {
            delay(420)
            if(place.room!="empty") (1..sampleCount).forEach { boards[sampleId(it)]=exampleBoard(it) }
            state.value=when(place.room) {
                "full" -> LinkState.Full
                "limit" -> LinkState.LimitReached(System.currentTimeMillis()+3600000)
                "asleep" -> LinkState.Asleep
                "wrong" -> LinkState.WrongComputer
                "revoked" -> LinkState.NoAccess
                "connecting" -> LinkState.Connecting
                else -> if(place.online) LinkState.Ready else LinkState.Unreachable
            }
        }
    }
    override fun watch(board: String?) {
        if(board==sampleId(1) && boards[board]?.s("status")=="working" && !jobs.containsKey(board)) animate(board,true)
    }
    private fun publish(id: String, b: Obj) {
        boards[id]=b
        news.tryEmit("""{"type":"many","list":[{"type":"board","board":$b}]}""")
    }
    private fun animate(id: String, poster: Boolean=false) {
        jobs[id]=scope.launch {
            for(i in 2..4) {
                delay(if(poster) 6500 else 2300)
                while(!visible) delay(400)
                val b=boards[id] ?: return@launch
                val line=listOf("Checking the details","Finishing the layout","Finished")[i-2]
                val extra=buildJsonObject {
                    val sample=if(poster) exampleBoard(1,i) else null
                    if(sample!=null) {
                        val turns=b.list("turns")
                        val update=sample.list("turns").last().filterKeys { it in setOf("plan","reply","took") }
                        put("turns",JsonArray(turns.dropLast(1)+Obj(turns.last()+update)))
                    }
                    putJsonObject("live") { put("line",sample?.obj("live")?.s("line") ?: line) }
                    if(i==4) {
                        put("status","done")
                        if(b.list("frames").isEmpty()) putJsonArray("frames") { addJsonObject { put("shot",samplePic(4)) } }
                    }
                }
                publish(id,Obj(b+extra))
            }
        }
    }
    override suspend fun ask(method: String, path: String, body: ByteArray?, type: String?): Reply {
        fun ok(data: Any)=Reply(200,emptyMap(),data.toString().encodeToByteArray())
        if (path.startsWith("/shots/")) {
            val key=path.substringAfterLast('/').substringBefore('.')
            return Reply(200,emptyMap(),photos[key] ?: context.assets.open(key.takeLast(4).toInt(16).let { if(it<=5) "$it.png" else "$it.webp" }).use { it.readBytes() })
        }
        if(state.value==LinkState.Asleep) state.value=LinkState.Ready
        if(path=="/api/state?me") {
            if(state.value==LinkState.Unreachable) state.value=LinkState.Ready
            return ok("{}")
        }
        if(path.endsWith("/single")) {
            if(path=="/api/boards/${sampleId(4)}/single") return ok(buildJsonObject {
                put("html","""<meta name="viewport" content="width=device-width"><style>body{background:#f9c8c1;color:#511809;margin:0;padding:10vw;font:5vw Georgia}h1{font-size:16vw;margin:0}button{font:inherit;padding:2vw 4vw;color:white;background:#511809;border:none}</style><h1>Sprig</h1><p>Flowers on your doorstep</p><button onclick="this.textContent='Saturday bouquet selected'">Choose Saturday flowers</button>""")
            })
            return Reply(404, emptyMap(),ByteArray(0))
        }
        delay(160)
        if(path=="/api/state") {
            if(place.room=="loading") delay(10000)
            if(place.room=="disconnected") throw IOException()
            if(place.room=="failed" && !failed) { failed=true; error("Demo") }
            return ok(buildJsonObject {
                put("folders",JsonArray(folders)); put("boards",JsonArray(boards.values.toList())); put("crew",agents.getValue("crew"))
                putJsonObject("me") { put("role",place.role.name.lowercase()) }
            })
        }
        if(path=="/api/models") return ok(sampleModels)
        if(path.startsWith("/api/upload")) {
            val key=(photos.size+100).toString(16).padStart(32,'0')
            photos[key]=checkNotNull(body)
            return ok("""{"id":"$key","shot":"$key"}""")
        }
        val data=parse(body?.decodeToString().orEmpty()) ?: Obj(emptyMap())
        val create=path=="/api/boards"
        val id=if(create) sampleId(boards.size+1) else path.split('/')[3]
        val b=boards[id] ?: buildJsonObject { put("id",id); put("title",data.s("text").take(52)); put("by","Wren") }
        val extra=buildJsonObject {
            put("updated",System.currentTimeMillis())
            when {
                path.endsWith("/prompt") && b.s("status")=="working" -> {
                    val turns=b.list("turns")
                    val last=turns.lastOrNull() ?: Obj(emptyMap())
                    val follow=buildJsonObject {
                        put("text",data.s("text"))
                        putJsonArray("gave") { data.list("attached").forEach { addJsonObject { put("shot",it.s("upload")) } } }
                    }
                    val updated=Obj(last+("added" to JsonArray(last.list("added")+follow)))
                    put("turns",JsonArray(turns.dropLast(1)+updated))
                }
                method=="PATCH" -> data.forEach { (k,v) -> put(k,v) }
                path.endsWith("/items") -> put("items",JsonArray(b.list("items")+buildJsonObject {
                    putJsonArray("talk") { addJsonObject { put("text",data.s("talk")); putJsonObject("by") { put("name","You") } } }
                }))
                path.endsWith("/stop") -> { put("status","stopped"); putJsonArray("asks") {} }
                else -> {
                    jobs.remove(id)?.cancel()
                    put("status","working"); putJsonArray("asks") {}
                    putJsonObject("live") { put("line","Putting the first pieces together") }
                    if(data.s("text").isNotEmpty()) {
                        if(create && "model" in data) put("model",data.obj("model"))
                        val model=if(create) data.obj("model") else b.obj("model")
                        put("error","")
                        put("by",sampleModels.list("models").find { it.modelKey()==model.modelKey() }?.s("from") ?: b.s("by"))
                        put("turns",JsonArray(b.list("turns")+buildJsonObject {
                            put("id","new"+b.list("turns").size); put("text",data.s("text"))
                            putJsonArray("gave") { data.list("attached").forEach { addJsonObject { put("shot",it.s("upload")) } } }
                        }))
                    }
                }
            }
        }
        if(path.endsWith("/stop")) jobs.remove(id)?.cancel()
        publish(id,Obj(b+extra))
        if(extra.s("status")=="working") animate(id)
        return ok("""{"id":"$id"}""")
    }
}
