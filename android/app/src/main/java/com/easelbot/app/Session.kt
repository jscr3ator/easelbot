package com.easelbot.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import com.easelbot.app.link.*
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.serialization.json.*
import java.io.IOException

data class Room(val connection: LinkState = LinkState.Connecting, val library: Library? = null,
                val models: List<Model> = emptyList(), val standard: String = "", val problem: String? = null,
                val modelError: Boolean = false)

class Report(val words: String): Exception(words)
fun Throwable.explain() = when(this) {
    is Report -> words
    is LinkException -> message ?: "Something went wrong. Please try again."
    is IOException -> "You may be offline. Check your connection and try again."
    else -> "Something went wrong. Please try again."
}
data class Draft(val text: String, val upload: String? = null, val model: Model? = null,
                 val level: String = "", val who: String = "auto", val about: String = "", val more: List<String> = emptyList())
data class Attachment(val upload: String, val shot: String, val about: String="", val crop: Bitmap?=null)
data class Writing(val text: String="", val pictures: List<Attachment> = emptyList(), val model: String="", val level: String="", val who: String="none")

fun Draft.body(create: Boolean, owner: Boolean) = buildJsonObject {
    put("text",text.trim().ifEmpty { "Have a look at this picture." })
    if (upload!=null) putJsonArray("attached") {
        (listOf(upload)+more).forEach { id -> addJsonObject { put("upload",id) } }
    }
    if (about.isNotBlank()) put("about",about.take(600))
    if (owner) put("who",who)
    if (create) {
        model?.let { put("model",it.wire()) }
        if (level.isNotEmpty()) put("think",level)
    }
}

class Session(val computer: Computer, internal val pictureDispatcher: CoroutineDispatcher = Dispatchers.IO) {
    // Scoped to the open computer. Neither words nor private pictures go into saved-state bundles.
    val drafts = androidx.compose.runtime.mutableStateMapOf<String,androidx.compose.runtime.MutableState<Writing>>()
    val refreshing = MutableStateFlow(false)
    suspend fun single(id: String): String? = withContext(Dispatchers.IO) {
        require(id.boardId()!=null)
        val reply=computer.ask("GET","/api/boards/$id/single")
        if(reply.status==401) deny()
        if(reply.status!=200 || reply.body.size>14_000_000) return@withContext null
        parse(reply.body.decodeToString())?.takeIf { it.words("missing").isEmpty() }?.s("html")?.takeIf { it.isNotBlank() && it.length<=12_000_000 }
    }
    suspend fun change(board: Board, values: Obj) {
        check(room.value.library?.role==Role.OWN)
        read("PATCH","/api/boards/${board.id}",values)
    }
    suspend fun attach(bytes: ByteArray, about: String="", crop: Bitmap?=null): Attachment {
        val name=if(about.isBlank()) "Photo" else "Circled"
        val file=read("POST","/api/upload?name=$name.jpg",photo=bytes)
        return Attachment(checkNotNull(file.s("id").picture()),checkNotNull(file.image()),about,crop)
    }

    private val current = MutableStateFlow(Room())
    val room = current.asStateFlow()
    private val attempts = MutableStateFlow(0)
    private val cache = object: LruCache<String,Bitmap>(24*1024*1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }
    private val decoding = Semaphore(3)

    fun retry() { refreshing.value=true; attempts.update { it+1 } }
    private fun deny() {
        cache.evictAll()
        drafts.clear()
        current.value = Room(LinkState.NoAccess)
    }
    suspend fun read(method: String, path: String, data: Obj? = null, photo: ByteArray? = null): Obj = withContext(Dispatchers.IO) {
        val type = if (photo!=null) "image/jpeg" else if (data!=null) "application/json" else null
        val reply = computer.ask(method,path,photo ?: data?.toString()?.encodeToByteArray(),type)
        if (reply.status == 401) deny()
        val result = parse(reply.body.decodeToString())
        if (reply.status !in 200..299) throw Report(result?.s("error")?.plain()?.take(240)?.takeIf { it.isNotEmpty() }
            ?: "The computer couldn’t do that. Check the canvas and try again.")
        result ?: if (reply.body.isEmpty()) Obj(emptyMap()) else throw Report("The computer sent an unreadable reply. Try again.")
    }

    suspend fun run() = withContext(Dispatchers.IO) {
        combine(computer.state,attempts) { state,n -> state to n }.collectLatest { (state,_) ->
            if (state==LinkState.NoAccess || current.value.connection==LinkState.NoAccess) { deny(); return@collectLatest }
            current.value = if(state==LinkState.Ready && current.value.library!=null) current.value.copy(problem=null) else Room(state)
            if (state!=LinkState.Ready) return@collectLatest
            try {
                coroutineScope {
                    // Subscribe before requesting the initial snapshot. Apply queued news in wire order.
                    val news = Channel<String>(64)
                    launch(start=CoroutineStart.UNDISPATCHED) { computer.news.collect { news.send(it) } }
                    val data=read("GET","/api/state")
                    val library = snapshot(data,computer.place.role)
                    current.update { it.copy(library=library) }
                    refreshing.value=false
                    if (library.role == Role.OWN) launch { loadModels() }
                    for (raw in news) {
                        val event = parse(raw) ?: continue
                        if (event.s("type")=="ready") {
                            if (event["at"]!=null && event["at"]!=data["at"] && computer.news.replayCache.isEmpty()) retry()
                            continue
                        }
                        current.update { it.copy(library=it.library?.news(event)) }
                        if (current.value.library?.revoked==true) deny()
                    }
                }
            } catch (cancel: CancellationException) { throw cancel }
            catch (error: Exception) { refreshing.value=false; current.update { it.copy(problem=error.explain()) } }
        }
    }
    suspend fun loadModels() {
        try {
            val list = read("GET","/api/models")
            val options = models(list)
            current.update { it.copy(models=options,standard=list.obj("defaultModel").modelKey(),modelError=false) }
        } catch (cancel: CancellationException) { throw cancel }
        catch (_: Exception) { current.update { it.copy(modelError=true) } }
    }

    suspend fun send(board: Board?, draft: Draft): String {
        val library = checkNotNull(room.value.library)
        val role = library.role
        val id = board?.id
        val path = "/api/boards"
        if (board!=null && role.commentsOnly(board)) {
            read("POST","$path/$id/items",buildJsonObject {
                put("talk",draft.text.trim()); put("x",40); put("y",40+board.comments.size*80)
                board.latest?.let { put("turn",it.id) }
            })
            return board.id
        }
        check(role.mayAsk(board))
        if (role!=Role.OWN && draft.text.trimStart().firstOrNull() in listOf('/','!'))
            throw Report("Write a request in words. Only the owner can run commands.")
        val body = draft.body(board==null, role==Role.OWN)
        if (board==null) {
            val newId = read("POST",path,body).s("id").boardId() ?: throw Report("Check Projects to see if your canvas was created.")
            // A new canvas may arrive in the next half-second Pace bundle.
            withTimeoutOrNull(2500) { room.first { state -> state.library?.boards?.any { it.id==newId }==true } }
            if (room.value.library?.boards?.none { it.id==newId }==true) retry()
            return newId
        }
        if (!board.working && role==Role.OWN) {
            val patch = buildJsonObject {
                if (draft.model!=null && draft.model.key!=board.model) put("model",draft.model.wire())
                if (draft.level.isNotBlank() && draft.level!=board.level) put("think",draft.level)
            }
            if (patch.isNotEmpty()) read("PATCH","$path/$id",patch)
        }
        read("POST","$path/$id/prompt",body)
        return board.id
    }
    suspend fun stop(board: Board) {
        check(room.value.library?.role?.mayStop()==true)
        read("POST","/api/boards/${board.id}/stop", buildJsonObject {})
    }
    suspend fun answer(board: Board, ask: Obj, body: Obj) {
        val key = ask.s("id")
        val library = checkNotNull(room.value.library)
        check(library.role.mayAnswer() && key.matches(Regex("[a-zA-Z0-9_-]+")) &&
            library.boards.find { it.id==board.id }?.asks?.contains(ask)==true)
        read("POST","/api/boards/${board.id}/asks/$key",body)
    }

    /** The untouched picture, for the scenes. Null when it can't be had. */
    suspend fun picture(id: String): ByteArray? = withContext(pictureDispatcher) {
        if (id.picture()==null) return@withContext null
        val reply=computer.ask("GET","/shots/$id.png")
        if (reply.status==401) deny()
        reply.body.takeIf { reply.status==200 }
    }
    suspend fun image(id: String, width: Int): Bitmap = withContext(pictureDispatcher) {
        require(id.picture()!=null)
        val key = "$id/$width"
        cache.get(key) ?: decoding.withPermit {
            cache.get(key) ?: run {
                val reply = computer.ask("GET","/shots/$id.png")
                if (reply.status==401) deny()
                require(reply.status==200)
                val data = reply.body
                val opts = BitmapFactory.Options().apply { inJustDecodeBounds=true }
                BitmapFactory.decodeByteArray(data,0,data.size,opts)
                require(opts.outWidth in 1..65535 && opts.outHeight in 1..65535)
                opts.inSampleSize=1
                while (opts.outWidth/opts.inSampleSize>width*1.5 ||
                    opts.outHeight/opts.inSampleSize>4096 ||
                    opts.outWidth.toLong()*opts.outHeight/opts.inSampleSize/opts.inSampleSize>4_000_000)
                    opts.inSampleSize*=2
                opts.inJustDecodeBounds=false
                checkNotNull(BitmapFactory.decodeByteArray(data,0,data.size,opts)).also { cache.put(key,it) }
            }
        }
    }
}
