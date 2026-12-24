package com.easelbot.app.link

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** One small file only this app can read, never part of a backup, locked with a key that cannot leave this phone. */
class PhoneVault(context: Context) : Vault {
  private val file = AtomicFile(File(context.noBackupFilesDir, "kept"))
  private val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  private fun key(): SecretKey = store.getKey(NAME, null) as? SecretKey ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
    init(KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build()); generateKey()
  }

  override fun read(): String? = try {
    val b = file.readFully(); String(Cipher.getInstance(WAY).run { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, b, 0, 12)); doFinal(b, 12, b.size - 12) })
  } catch (e: Exception) { null } // nothing kept yet, or a file from another phone: start empty

  override fun write(text: String?) {
    if (text == null) return file.delete()
    val c = Cipher.getInstance(WAY).apply { init(Cipher.ENCRYPT_MODE, key()) }; val b = c.iv + c.doFinal(text.toByteArray()); val out = file.startWrite()
    try { out.write(b); file.finishWrite(out) } catch (e: Exception) { file.failWrite(out); throw e }
  }
  private companion object { const val NAME = "easelbot"; const val WAY = "AES/GCM/NoPadding" }
}
