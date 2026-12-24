package com.easelbot.app.link
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow

enum class Role { OWN, WATCH, COMMENT, BRING, ASK }
data class Place(val room: String, val name: String, val owner: String, val role: Role, val online: Boolean)
sealed interface LinkState {
  data object Idle : LinkState
  data object Connecting : LinkState
  data object Ready : LinkState
  data object Asleep : LinkState          // frozen to save the relay, wakes by itself on use
  data object Unreachable : LinkState     // computer off or Easelbot closed, tries again by itself
  data object Full : LinkState            // too many people right now, tries again by itself
  data class LimitReached(val opensAt: Long) : LinkState
  data object WrongComputer : LinkState
  data object NoAccess : LinkState
}
class Reply(val status: Int, val headers: Map<String, String>, val body: ByteArray)
interface Computer {
  val place: Place
  val state: StateFlow<LinkState>
  /** Live messages as JSON text, the same ones the web page gets. */
  val news: SharedFlow<String>
  suspend fun ask(method: String, path: String, body: ByteArray? = null, type: String? = null): Reply
  /** Which canvas is open, or null. */
  fun watch(board: String?)
}
interface Links {
  val places: StateFlow<List<Place>>
  val account: StateFlow<String?>
  /** The text of a scanned or pasted link. Throws with a sentence to show. */
  suspend fun addLink(text: String): Place
  suspend fun signIn(name: String, password: CharArray)
  fun signOut()
  fun remove(room: String)
  suspend fun refresh()
  fun open(room: String): Computer
  /** The app went to the back or came to the front. */
  fun visible(yes: Boolean)
}
