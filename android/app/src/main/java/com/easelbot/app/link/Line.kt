package com.easelbot.app.link

import java.math.BigInteger
import java.nio.ByteBuffer
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.interfaces.ECPublicKey
import java.security.spec.ECFieldFp
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPublicKeySpec
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyAgreement
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/** The same sealed line as public/tunnel.js. The relay in between only sees scrambled bytes. */
internal object Seal {
  val curve: ECParameterSpec = AlgorithmParameters.getInstance("EC").run { init(ECGenParameterSpec("secp256r1")); getParameterSpec(ECParameterSpec::class.java) }
  fun sha(b: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(b)
  fun b64(b: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(b)
  fun unb64(s: String): ByteArray = Base64.getUrlDecoder().decode(s)
  fun hmac(key: ByteArray, vararg parts: ByteArray): ByteArray = Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(key, "HmacSHA256")); parts.forEach { update(it) }; doFinal() }

  fun hkdf(secret: ByteArray, salt: ByteArray, info: String, size: Int): ByteArray {
    val prk = hmac(if (salt.isEmpty()) ByteArray(32) else salt, secret)
    var last = ByteArray(0); var out = ByteArray(0); var i = 1
    while (out.size < size) { last = hmac(prk, last, info.toByteArray(), byteArrayOf(i++.toByte())); out += last }
    return out.copyOf(size)
  }

  private fun fixed(n: BigInteger): ByteArray { val b = n.toByteArray(); return if (b.size >= 32) b.copyOfRange(b.size - 32, b.size) else ByteArray(32 - b.size) + b }
  fun raw(k: ECPublicKey): ByteArray = byteArrayOf(4) + fixed(k.w.affineX) + fixed(k.w.affineY)

  /** A public key from outside. A point that is not on the curve could give the secret away, so it is refused. */
  fun point(b: ByteArray): ECPublicKey {
    require(b.size == 65 && b[0] == 4.toByte()) { "key" }
    val x = BigInteger(1, b.copyOfRange(1, 33)); val y = BigInteger(1, b.copyOfRange(33, 65)); val p = (curve.curve.field as ECFieldFp).p
    require(x < p && y < p && y.multiply(y).mod(p) == x.pow(3).add(curve.curve.a.multiply(x)).add(curve.curve.b).mod(p)) { "key" }
    return KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(ECPoint(x, y), curve)) as ECPublicKey
  }
  fun dh(mine: PrivateKey, theirs: ECPublicKey): ByteArray = KeyAgreement.getInstance("ECDH").run { init(mine); doPhase(theirs, true); generateSecret() }
  fun fresh() = KeyPairGenerator.getInstance("EC").run { initialize(ECGenParameterSpec("secp256r1")); generateKeyPair() }
  fun gcm(mode: Int, key: ByteArray, iv: ByteArray, b: ByteArray): ByteArray = Cipher.getInstance("AES/GCM/NoPadding").run { init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(128, iv)); doFinal(b) }
}

internal class WrongComputerException : Exception("This is not the computer the link was made for.")

/**
 * The calling end. [out] carries bytes away in order. [hear] must be called from one thread at a time.
 * [print] is the fingerprint of the computer's lasting key, from the link, so nobody in between can take its place.
 */
internal class Line(private val print: String, private val out: (ByteArray) -> Unit, private val on: (kind: Int, id: Int, last: Boolean, body: ByteArray) -> Unit, private val ready: () -> Unit) {
  private val mine = Seal.fresh(); private val hi = Seal.raw(mine.public as ECPublicKey)
  private var up: ByteArray? = null; private var down: ByteArray? = null; private var sent = 0L; private var got = 0L; private var greeted = false

  fun start() = out(hi)

  @Synchronized fun say(kind: Int, id: Int, body: ByteArray = ByteArray(0), last: Boolean = true) {
    val key = checkNotNull(up) { "not ready" }; var at = 0
    do {
      val end = minOf(at + PIECE, body.size); val p = ByteBuffer.allocate(6 + end - at).put(kind.toByte()).put(if (end == body.size && last) 1 else 0).putInt(id).put(body, at, end - at).array()
      out(Seal.gcm(Cipher.ENCRYPT_MODE, key, nonce(sent++), p)); at = end
    } while (at < body.size)
  }

  /** Throws when anything is odd. The caller then closes the line for good. */
  fun hear(b: ByteArray) {
    val key = down ?: return greet(b); require(b.size >= 22) { "short" }
    val p = Seal.gcm(Cipher.DECRYPT_MODE, key, nonce(got++), b); val kind = p[0].toInt()
    if (!greeted) { require(kind == READY) { "order" }; greeted = true; ready(); return }
    on(kind, ByteBuffer.wrap(p, 2, 4).int, p[1] == 1.toByte(), p.copyOfRange(6, p.size))
  }

  private fun greet(b: ByteArray) {
    require(b.size == 130) { "hello" }; val s = b.copyOfRange(0, 65); val e = b.copyOfRange(65, 130)
    if (!MessageDigest.isEqual(Seal.b64(Seal.sha(s)).toByteArray(), print.toByteArray())) throw WrongComputerException()
    val bits = Seal.hkdf(Seal.dh(mine.private, Seal.point(s)) + Seal.dh(mine.private, Seal.point(e)), Seal.sha(hi + s + e), "loupe line v1", 64)
    synchronized(this) { up = bits.copyOfRange(0, 32) }; down = bits.copyOfRange(32, 64)
  }
  private fun nonce(n: Long): ByteArray = ByteBuffer.allocate(12).putInt(0).putLong(n).array()

  companion object { const val ASK = 1; const val ASK_BODY = 2; const val SAY = 3; const val SAY_BODY = 4; const val NEWS = 5; const val TELL = 6; const val CLOSE = 7; const val READY = 8; private const val PIECE = 48000 }
}
