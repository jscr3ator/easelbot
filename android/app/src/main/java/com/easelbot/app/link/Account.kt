package com.easelbot.app.link

import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

internal val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; encodeDefaults = false; explicitNulls = false }

/** One computer this phone can open, as the website keeps it in the locked box. Without a key it was taken off the list. */
@Serializable internal data class Spot(val room: String, val print: String? = null, val key: String? = null, val role: String? = null, val owner: String? = null, val name: String? = null, val at: Long = 0)

/** What proves the account ([pass]) and what opens its box ([lock]). The lock never leaves the phone. */
@Serializable internal data class Login(val name: String, val pass: String, val lock: String)

internal object Account {
  private val list = ListSerializer(Spot.serializer())
  fun tidy(name: String) = name.trim().lowercase(java.util.Locale.ROOT)

  /** The same two keys far.js makes. Slow on purpose, so call it away from the main thread. */
  fun login(name: String, password: CharArray): Login {
    val buffer = Charsets.UTF_8.encode(java.nio.CharBuffer.wrap(password)); val pass = ByteArray(buffer.remaining()).also { buffer.get(it) }
    try { val base = pbkdf2(pass, ("loupe account " + tidy(name)).toByteArray(), 600_000); return Login(tidy(name), Seal.b64(Seal.hkdf(base, ByteArray(0), "who", 32)), Seal.b64(Seal.hkdf(base, ByteArray(0), "box", 32))) } finally { pass.fill(0); if (buffer.hasArray()) buffer.array().fill(0) }
  }
  private fun pbkdf2(pass: ByteArray, salt: ByteArray, rounds: Int): ByteArray {
    val mac = Mac.getInstance("HmacSHA256"); mac.init(SecretKeySpec(if (pass.isEmpty()) ByteArray(1) else pass, "HmacSHA256")); mac.update(salt); var u = mac.doFinal(byteArrayOf(0, 0, 0, 1)); val out = u.clone()
    repeat(rounds - 1) { u = mac.doFinal(u); for (i in out.indices) out[i] = (out[i].toInt() xor u[i].toInt()).toByte() }; return out
  }

  fun open(lock: String, box: String): List<Spot> { val b = Seal.unb64(box); require(b.size > 28); return json.decodeFromString(list, String(Seal.gcm(Cipher.DECRYPT_MODE, Seal.unb64(lock), b.copyOf(12), b.copyOfRange(12, b.size)))) }
  fun close(lock: String, spots: List<Spot>): String { val iv = ByteArray(12).also { SecureRandom().nextBytes(it) }; return Seal.b64(iv + Seal.gcm(Cipher.ENCRYPT_MODE, Seal.unb64(lock), iv, json.encodeToString(list, spots).toByteArray())) }

  /** Both lists together. For the same place the newest wins, also when it was taken off the list. */
  fun merge(a: List<Spot>, b: List<Spot>): List<Spot> {
    val m = LinkedHashMap<String, Spot>(); for (s in a + b) if (ROOM.matches(s.room) && (m[s.room]?.at ?: -1) < s.at) m[s.room] = s; return m.values.sortedByDescending { it.at }.take(60)
  }
  val ROOM = Regex("[0-9a-f]{32}")
}

/** A link from the computer: which one it is, the fingerprint of its key, and a ticket that works once. */
internal data class Ticket(val room: String, val print: String, val ticket: String) {
  companion object {
    fun of(text: String, site: String): Ticket {
      val m = Regex("""^(https?://[^/\s]+)/r/([0-9a-f]{32})#([\w-]{43})\.([0-9a-f]{48})$""").matchEntire(text.trim()) ?: throw LinkException(if (text.contains("/r/")) "This link is not complete. Ask for a new one." else "This is not a code from Easelbot. On your computer, press Share, My other devices, Connect a phone.")
      val at = m.groupValues[1].lowercase(java.util.Locale.ROOT).replace("://www.", "://"); if (at != site) throw LinkException("This code leads to another website, so nothing was opened.")
      return Ticket(m.groupValues[2], m.groupValues[3], m.groupValues[4])
    }
  }
}
/** Something went wrong in a way a person can read. */
class LinkException(message: String) : Exception(message)
