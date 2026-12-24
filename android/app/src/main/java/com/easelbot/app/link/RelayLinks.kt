package com.easelbot.app.link

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.random.Random
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.runInterruptible
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString

/** Where the keys are kept. On the phone that is a file only this app can read, locked with a key from the Android Keystore. */
interface Vault { fun read(): String?; fun write(text: String?) }
@Serializable internal data class Kept(val account: Login? = null, val spots: List<Spot> = emptyList())

internal class Closed(val code: Int, message: String) : IOException(message)

/** One open line to one computer: questions, answers and live news. Dies once and never comes back. */
internal class Wire(private val http: OkHttpClient, url: String, print: String, private val news: (String) -> Unit, private val gone: (Wire, Throwable) -> Unit, private val scope: CoroutineScope) {
  private class Open(val done: CompletableDeferred<Reply> = CompletableDeferred(), var head: JsonObject? = null, val body: ByteArrayOutputStream = ByteArrayOutputStream())
  private val open = ConcurrentHashMap<Int, Open>(); private val ids = AtomicInteger(); private val part = ByteArrayOutputStream(); val ready = CompletableDeferred<Unit>()
  @Volatile private var dead: Throwable? = null; @Volatile var heard = System.nanoTime(); private set; private val many = Semaphore(40); private val shots = Semaphore(8); private var beat: Job? = null
  private val line = Line(print, { if (!ws.send(it.toByteString())) end(IOException("The connection was lost.")) }, ::on) { ready.complete(Unit) }
  private val ws: WebSocket = http.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
    override fun onOpen(webSocket: WebSocket, response: Response) { try { line.start() } catch (e: Exception) { end(e) } }
    override fun onMessage(webSocket: WebSocket, bytes: ByteString) { heard = System.nanoTime(); if (dead == null) try { line.hear(bytes.toByteArray()) } catch (e: Exception) { end(if (e is WrongComputerException) e else IOException("The line was not safe, so it was closed.")) } }
    override fun onMessage(webSocket: WebSocket, text: String) {} // the relay answering a ping. It says nothing about the computer, so it does not count as a sign of life
    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); end(Closed(code, "The connection was closed.")) }
    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = end(Closed(code, "The connection was closed."))
    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = end(Closed(response?.code ?: 0, "The connection was lost."))
  })

  init { beat = scope.launch { while (dead == null) { delay(30_000); ws.send("{\"ping\":1}") } } }

  fun end(why: Throwable) {
    synchronized(this) { if (dead != null) return; dead = why }; beat?.cancel(); ready.completeExceptionally(why); ws.close(1000, null)
    scope.launch { delay(2000); ws.cancel() }; for (x in open.values) x.done.completeExceptionally(IOException("The connection was lost.")); open.clear(); gone(this, why)
  }

  private fun on(kind: Int, id: Int, last: Boolean, b: ByteArray) {
    when (kind) {
      Line.NEWS -> { if (part.size() + b.size > MOST) throw IOException("large"); part.write(b); if (last) { val t = part.toString("UTF-8"); part.reset(); news(t) } }
      Line.CLOSE -> end(Closed(401, "You no longer have access."))
      Line.SAY -> open[id]?.head = json.parseToJsonElement(String(b)).jsonObject
      Line.SAY_BODY -> { val x = open[id] ?: return; if (x.body.size() + b.size > MOST) { open.remove(id); x.done.completeExceptionally(IOException("That is too large for the phone.")); return }; x.body.write(b); if (last) { open.remove(id); x.done.complete(Reply(x.head?.get("status")?.jsonPrimitive?.contentOrNull?.toIntOrNull() ?: 500, (x.head?.get("headers") as? JsonObject)?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.contentOrNull?.let { k.lowercase() to it } }?.toMap().orEmpty(), x.body.toByteArray())) } }
    }
  }

  fun tell(text: String) { try { line.say(Line.TELL, 0, text.toByteArray()) } catch (e: Exception) { end(e) } }

  suspend fun ask(method: String, path: String, body: ByteArray?, type: String?, key: String?): Reply = many.withPermit { if (path.startsWith("/shots/")) shots.withPermit { put(method, path, body, type, key) } else put(method, path, body, type, key) }

  private suspend fun put(method: String, path: String, body: ByteArray?, type: String?, key: String?): Reply {
    dead?.let { throw IOException("The connection was lost.") }; val id = ids.incrementAndGet(); val x = Open(); open[id] = x; dead?.let { open.remove(id); throw IOException("The connection was lost.") }
    try {
      val head = buildJsonObject { put("method", method); put("path", path); put("headers", buildJsonObject { key?.let { put("authorization", "Bearer $it") }; type?.let { put("content-type", it) } }) }
      withContext(Dispatchers.IO) { synchronized(line) { line.say(Line.ASK, id, head.toString().toByteArray(), false); line.say(Line.ASK_BODY, id, body ?: ByteArray(0)) } }
      // Work that really takes long is left alone. A computer that gives no sign of life at all is not.
      while (true) {
        withTimeoutOrNull(10_000) { x.done.await() }?.let { return it }
        if (path != "/api/awake" && System.nanoTime() - heard > 10_000_000_000) if (withTimeoutOrNull(12_000) { try { put("GET", "/api/awake", null, null, key) } catch (e: IOException) { null } } == null && !x.done.isCompleted) end(IOException("The other computer does not answer."))
      }
    } finally { open.remove(id) }
  }
  private companion object { const val MOST = 64_000_000 }
}

/**
 * Everything the app knows about getting to a computer, over [site]. Addresses other than https are only for tests.
 * [device] is what this phone is called in the list on the computer.
 */
class RelayLinks(private val vault: Vault, private val device: String, private val site: String = "https://easelbot.com", private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)) : Links {
  init { require(site.startsWith("https://") || Regex("http://127\\.0\\.0\\.1:\\d+").matches(site)) { "Only https" } }
  internal val http = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).followRedirects(false).build()
  private val lock = Any(); private var kept = try { vault.read()?.let { json.decodeFromString(Kept.serializer(), it) } ?: Kept() } catch (e: Exception) { Kept() }; private var on = emptySet<String>()
  private val _places = MutableStateFlow(shown()); override val places = _places.asStateFlow()
  private val _account = MutableStateFlow(kept.account?.name); override val account = _account.asStateFlow()
  private val computers = HashMap<String, RelayComputer>(); private val syncing = Mutex()

  private fun shown() = kept.spots.filter { it.key != null && it.print != null }.map { place(it) }
  private fun place(s: Spot): Place { val role = Role.entries.find { it.name.lowercase() == s.role } ?: Role.WATCH; return Place(s.room, s.name ?: if (role == Role.OWN) "My computer" else "${s.owner?.ifBlank { null } ?: "Someone"}’s canvases", s.owner.orEmpty(), role, s.room in on) }
  private fun keep(change: (Kept) -> Kept) = synchronized(lock) { kept = change(kept); vault.write(json.encodeToString(Kept.serializer(), kept)); _account.value = kept.account?.name; _places.value = shown() }
  internal fun spot(room: String) = synchronized(lock) { kept.spots.find { it.room == room && it.key != null } }
  internal fun lost(room: String) { keep { it.copy(spots = Account.merge(listOf(Spot(room, at = now())), it.spots)) }; saveSoon() }
  internal fun url(room: String) = site.replaceFirst("http", "ws") + "/v/" + room
  private fun now() = System.currentTimeMillis()
  private fun saveSoon() { scope.launch { try { sync() } catch (e: CancellationException) { throw e } catch (e: Exception) { /* tried again at the next look */ } } }

  private suspend fun post(path: String, body: JsonObject): JsonObject = runInterruptible(Dispatchers.IO) {
    val r = try { http.newCall(Request.Builder().url(site + path).post(body.toString().toRequestBody("application/json".toMediaType())).build()).execute() } catch (e: IOException) { throw LinkException("No connection to the internet. Try again in a moment.") }
    r.use { val j = try { json.parseToJsonElement(it.body!!.string()).jsonObject } catch (e: Exception) { throw LinkException("The Easelbot website did not answer. Try again in a moment.") }; if (!it.isSuccessful) throw Refused(it.code, j["error"]?.jsonPrimitive?.contentOrNull ?: "That did not work."); j }
  }
  private class Refused(val status: Int, message: String) : Exception(message)
  private fun Login.ask(vararg more: Pair<String, JsonPrimitive>) = JsonObject(mapOf("name" to JsonPrimitive(name), "pass" to JsonPrimitive(pass)) + more)

  override suspend fun addLink(text: String): Place {
    val t = Ticket.of(text, site); val had = spot(t.room); val wire = Wire(http, url(t.room), t.print, {}, { _, _ -> }, scope)
    try {
      withTimeoutOrNull(12_000) { wire.ready.await() } ?: throw LinkException("That computer did not answer. Is Easelbot still open there?")
      val r = wire.ask("POST", "/enter", buildJsonObject { put("ticket", t.ticket); put("name", device) }.toString().toByteArray(), "application/json", had?.key)
      val key = (if (r.status == 200) json.parseToJsonElement(String(r.body)).jsonObject["key"]?.jsonPrimitive?.contentOrNull else had?.key?.takeIf { had.print == t.print }) ?: throw LinkException("That code was already used. Every code works once, so ask for a new one.")
      val me = wire.ask("GET", "/api/state?me", null, null, key).takeIf { it.status == 200 }?.let { json.parseToJsonElement(String(it.body)).jsonObject["me"] as? JsonObject } ?: throw LinkException("You no longer have access. Ask for a new code.")
      val role = me["role"]?.jsonPrimitive?.contentOrNull; val s = Spot(t.room, t.print, key, role, me["owner"]?.jsonPrimitive?.contentOrNull ?: if (role == "own") me["name"]?.jsonPrimitive?.contentOrNull else null, had?.name, now())
      on = on + t.room; keep { it.copy(spots = Account.merge(listOf(s), it.spots)) }; synchronized(computers) { computers.remove(t.room) }?.close(); saveSoon(); return place(s)
    } catch (e: LinkException) { throw e } catch (e: CancellationException) { throw e } catch (e: WrongComputerException) { throw LinkException("This is not the computer the code was made for, so nothing was opened.") } catch (e: Exception) {
      throw LinkException(when ((e as? Closed)?.code) { 4029 -> "The Easelbot website reached its limit for today. Try again tomorrow."; 4030 -> "The Easelbot website is full right now. Try again in a few minutes."; else -> "That computer did not answer. Is Easelbot still open there?" })
    } finally { wire.end(IOException("done")) }
  }

  override suspend fun signIn(name: String, password: CharArray) {
    val l = withContext(Dispatchers.Default) { try { Account.login(name, password) } finally { password.fill('\u0000') } }
    try { post("/account/open", l.ask()) } catch (e: Refused) { throw LinkException(e.message!!) }; keep { it.copy(account = l) }; sync(); refresh()
  }
  override fun signOut() { val l = synchronized(computers) { computers.values.toList().also { computers.clear() } }; l.forEach { it.close() }; on = emptySet(); keep { Kept() } }
  override fun remove(room: String) { synchronized(computers) { computers.remove(room) }?.close(); lost(room) }

  private suspend fun sync() = syncing.withLock {
    repeat(4) {
      val l = synchronized(lock) { kept.account } ?: return@withLock; val got = post("/account/open", l.ask()); val had = Account.open(l.lock, got["box"]!!.jsonPrimitive.content)
      synchronized(lock) { if (kept.account != l) return@withLock; keep { it.copy(spots = Account.merge(had, it.spots)) } }; val all = synchronized(lock) { kept.spots }; if (all == Account.merge(had, emptyList())) return@withLock
      try { post("/account/save", l.ask("rev" to got["rev"]!!.jsonPrimitive, "box" to JsonPrimitive(Account.close(l.lock, all)))); return@withLock } catch (e: Refused) { if (e.status != 409) throw e } // another device was faster: look again
    }
  }
  override suspend fun refresh() {
    try { sync() } catch (e: Refused) { if (e.status == 401) { signOut(); throw LinkException("Your password was changed or the account is gone. Sign in again.") } else throw LinkException(e.message!!) } catch (e: LinkException) { if (places.value.isEmpty()) throw e }
    val rooms = places.value.map { it.room }.take(20); val r = try { post("/online", JsonObject(mapOf("rooms" to JsonArray(rooms.map(::JsonPrimitive))))) } catch (e: Refused) { throw LinkException(e.message!!) }
    synchronized(lock) { on = (r["on"] as? JsonArray).orEmpty().mapNotNull { it.jsonPrimitive.contentOrNull }.toSet(); _places.value = shown() }
  }
  override fun open(room: String): Computer = synchronized(computers) { computers.getOrPut(room) { RelayComputer(this, scope, requireNotNull(places.value.find { it.room == room }) { "That computer is not on the list." }) } }
  @Volatile internal var seen = true; private set
  override fun visible(yes: Boolean) { seen = yes; synchronized(computers) { computers.values.toList() }.forEach { it.touched(yes) } }
}

/** Keeps the line to one computer while somebody is looking, and lets go of it when nobody is. */
internal class RelayComputer(private val links: RelayLinks, private val scope: CoroutineScope, override val place: Place) : Computer {
  private val _state = MutableStateFlow<LinkState>(LinkState.Idle); override val state = _state.asStateFlow()
  private val _news = MutableSharedFlow<String>(extraBufferCapacity = 512, onBufferOverflow = kotlinx.coroutines.channels.BufferOverflow.DROP_OLDEST); override val news = _news.asSharedFlow()
  private val one = Mutex(); @Volatile private var wire: Wire? = null; @Volatile private var board: String? = null; @Volatile private var over = false; private var again: Job? = null; private var tries = 0
  @Volatile private var touched = System.nanoTime(); @Volatile private var hid = if (links.seen) 0L else touched; @Volatile private var heard = 0L
  private val look = scope.launch { while (true) { delay(5000); val now = System.nanoTime(); if (wire != null && (if (hid != 0L) now - hid > MINUTE else now - touched > (if (now - heard < MINUTE) 30 else 10) * MINUTE)) sleep() } }

  private fun sleep() { val w = wire; wire = null; _state.value = LinkState.Asleep; again?.cancel(); w?.end(IOException("asleep")) }
  fun close() { over = true; look.cancel(); again?.cancel(); val w = wire; wire = null; w?.end(IOException("closed")) }
  fun touched(yes: Boolean) { if (!yes) { if (hid == 0L) hid = System.nanoTime(); return }; hid = 0; touched = System.nanoTime(); if (_state.value == LinkState.Asleep || (_state.value == LinkState.Unreachable && again?.isActive != true)) later(0) }
  override fun watch(board: String?) { this.board = board; touched = System.nanoTime(); wire?.takeIf { it.ready.isCompleted }?.tell(watching()) ?: later(0) }
  private fun watching() = buildJsonObject { put("watch", board) }.toString()

  private fun later(ms: Long) { if (over) return; again?.cancel(); again = scope.launch { delay(ms); if (hid == 0L) try { line() } catch (e: CancellationException) { throw e } catch (e: Exception) { /* the state says it */ } } }
  private fun failed(e: Throwable) {
    val code = (e as? Closed)?.code; val limit = (_state.value as? LinkState.LimitReached); val wait = (4000 * Math.pow(1.5, tries++.coerceAtMost(12).toDouble())).toLong().coerceAtMost(300_000)
    when {
      over -> {}
      e is WrongComputerException -> _state.value = LinkState.WrongComputer
      code == 401 -> { _state.value = LinkState.NoAccess; links.lost(place.room) }
      code == 4029 || limit != null -> { val t = System.currentTimeMillis(); val opens = t - t % 86_400_000 + 86_400_000; _state.value = LinkState.LimitReached(opens); later(opens - t + Random.nextLong(120_000)) }
      code == 4030 -> { _state.value = LinkState.Full; later(30_000 + Random.nextLong(30_000)) }
      code == 4031 -> _state.value = LinkState.Asleep
      else -> { _state.value = LinkState.Unreachable; later(wait + Random.nextLong(wait)) }
    }
  }

  private suspend fun line(): Pair<Wire, String> = one.withLock {
    val s = links.spot(place.room); if (over || s == null) { _state.value = LinkState.NoAccess; throw LinkException("You no longer have access. Ask for a new link if you still need it.") }
    (_state.value as? LinkState.LimitReached)?.let { if (System.currentTimeMillis() < it.opensAt) throw LinkException("The Easelbot website reached its limit for today."); _state.value = LinkState.Idle }
    if (_state.value == LinkState.WrongComputer) throw LinkException("This is not the right computer, so nothing was opened."); wire?.let { return@withLock it to s.key!! }
    _state.value = LinkState.Connecting; val w = Wire(links.http, links.url(place.room), s.print!!, { heard = System.nanoTime(); _news.tryEmit(it) }, { w, e -> if (wire === w) { wire = null; failed(e) } }, scope)
    try {
      withTimeoutOrNull(12_000) { w.ready.await() } ?: throw IOException("late"); val me = w.ask("GET", "/api/state?me", null, null, s.key); if (me.status == 401) throw Closed(401, "You no longer have access."); if (me.status != 200) throw IOException("odd")
    } catch (e: CancellationException) { w.end(IOException("stopped")); _state.value = LinkState.Idle; throw e } catch (e: Exception) { w.end(e); failed(e); throw IOException("That computer is not reachable right now.") }
    if (over) { w.end(IOException("closed")); throw IOException("closed") }
    wire = w; tries = 0; w.tell(buildJsonObject { put("key", s.key) }.toString()); w.tell(watching()); _state.value = LinkState.Ready; w to s.key!!
  }

  override suspend fun ask(method: String, path: String, body: ByteArray?, type: String?): Reply {
    require(path.startsWith("/api/") || path.startsWith("/shots/")) { "path" }; touched = System.nanoTime(); val (w, key) = line(); val r = w.ask(method, path, body, type, key)
    if (r.status == 401 && path.startsWith("/api/")) { wire = null; w.end(IOException("no access")); failed(Closed(401, "")) }; return r
  }
  private companion object { const val MINUTE = 60_000_000_000L }
}
