package com.treinopersonalizado.core.exchange

import java.nio.ByteBuffer
import java.security.GeneralSecurityException
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Backup com senha: PBKDF2-SHA256 e AES-GCM, no envelope de backup-crypto.ts. O PBKDF2 está escrito aqui
 * porque o do Android só existe com SHA-256 a partir do 8, e o Base64 do Java também.
 */
object BackupSeal {
    const val ITERATIONS = 310_000
    /** Fora disso o arquivo foi adulterado: fraco demais, ou minutos de cálculo no celular. */
    private val allowed = 100_000.0..5_000_000.0
    private const val TAG_BITS = 128
    private const val ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

    fun isSealed(file: Tree?) = file?.get("encrypted") == true

    /** `salt` (16 bytes) e `iv` (12 bytes) são sorteados por quem chama, com SecureRandom, um par novo por arquivo. */
    fun seal(content: String, password: String, salt: ByteArray, iv: ByteArray, appVersion: String, exportedAt: String?, iterations: Int = ITERATIONS): Tree = treeOf(
        "app" to BackupFile.APP, "backupVersion" to 2, "encrypted" to true, "appVersion" to appVersion, "exportedAt" to exportedAt, "algorithm" to "AES-GCM",
        "kdf" to mapOf("name" to "PBKDF2", "hash" to "SHA-256", "iterations" to iterations), "salt" to encode(salt), "iv" to encode(iv),
        "ciphertext" to encode(cipher(Cipher.ENCRYPT_MODE, password, salt, iv, iterations).doFinal(content.toByteArray())),
    )

    /** O conteúdo. Senha errada ou arquivo alterado: recusa, porque o AES-GCM autentica. */
    fun open(file: Tree, password: String): String {
        val kdf = tree(file["kdf"])
        val iterations = kdf?.get("iterations") as? Double ?: 0.0
        if (file["algorithm"] != "AES-GCM" || kdf?.get("name") != "PBKDF2" || kdf["hash"] != "SHA-256" || iterations % 1.0 != 0.0 || iterations !in allowed) throw GeneralSecurityException("formato de criptografia inválido")
        fun bytes(key: String) = decode(file[key] as? String ?: throw GeneralSecurityException("sem $key"))
        return String(cipher(Cipher.DECRYPT_MODE, password, bytes("salt"), bytes("iv"), iterations.toInt()).doFinal(bytes("ciphertext")))
    }

    private fun cipher(mode: Int, password: String, salt: ByteArray, iv: ByteArray, iterations: Int): Cipher =
        Cipher.getInstance("AES/GCM/NoPadding").apply { init(mode, SecretKeySpec(key(password, salt, iterations), "AES"), GCMParameterSpec(TAG_BITS, iv)) }

    /** PBKDF2 com um bloco só: a chave de 256 bits é do tamanho da saída do SHA-256. */
    internal fun key(password: String, salt: ByteArray, iterations: Int): ByteArray {
        val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(password.toByteArray(), "HmacSHA256")) }
        var u = mac.doFinal(salt + ByteBuffer.allocate(4).putInt(1).array())
        val out = u.clone()
        repeat(iterations - 1) {
            u = mac.doFinal(u)
            for (i in out.indices) out[i] = (out[i].toInt() xor u[i].toInt()).toByte()
        }
        return out
    }

    internal fun encode(bytes: ByteArray): String = buildString((bytes.size + 2) / 3 * 4) {
        for (i in bytes.indices step 3) {
            val left = bytes.size - i
            fun at(j: Int) = if (j < left) bytes[i + j].toInt() and 0xFF else 0
            val n = at(0) shl 16 or (at(1) shl 8) or at(2)
            append(ALPHABET[n shr 18]).append(ALPHABET[n shr 12 and 63]).append(if (left > 1) ALPHABET[n shr 6 and 63] else '=').append(if (left > 2) ALPHABET[n and 63] else '=')
        }
    }

    internal fun decode(text: String): ByteArray {
        val clean = text.trimEnd('=')
        if (clean.length % 4 == 1) throw GeneralSecurityException("base64 inválido")
        val out = ByteArray(clean.length * 3 / 4)
        var bits = 0
        var count = 0
        var at = 0
        for (c in clean) {
            val v = ALPHABET.indexOf(c)
            if (v < 0) throw GeneralSecurityException("base64 inválido")
            bits = bits shl 6 or v
            count += 6
            if (count >= 8) {
                count -= 8
                out[at++] = (bits shr count).toByte()
            }
        }
        return out
    }
}
