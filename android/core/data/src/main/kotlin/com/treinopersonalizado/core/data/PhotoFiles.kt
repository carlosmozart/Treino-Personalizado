package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.BadInput
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.security.MessageDigest

/** O aparelho não tem espaço para o que se vai gravar. */
class NoSpace : IOException("sem espaço")

/**
 * As imagens das fotos, uma por arquivo. Chegam em blocos num arquivo provisório, que só vira definitivo
 * depois de conferido. O nome do arquivo sai do id por resumo: o id pode ter vindo de uma cópia importada.
 */
internal class PhotoFiles(private val dir: File) {
    private fun file(id: String, kind: String): File {
        if (kind != FULL && kind != THUMB) throw BadInput("tipo de imagem desconhecido")
        return File(dir, "${hex(MessageDigest.getInstance("SHA-256").digest(id.toByteArray()))}.$kind")
    }
    private fun part(file: File) = File(dir, "${file.name}.part")

    /** Grava um bloco. Repetir um bloco já recebido corta o que veio depois dele, e nada fica duplicado. */
    fun write(id: String, kind: String, offset: Long, bytes: ByteArray) {
        if (bytes.size > MAX_BLOCK) throw BadInput("bloco grande demais")
        if (!dir.isDirectory && !dir.mkdirs()) throw IOException("a pasta das fotos não abriu")
        RandomAccessFile(part(file(id, kind)), "rw").use {
            if (offset < 0 || offset > it.length()) throw BadInput("falta um bloco da imagem")
            it.setLength(offset)
            it.seek(offset)
            it.write(bytes)
        }
    }

    /** Confere tamanho e resumo e põe a imagem no lugar definitivo. */
    fun finish(id: String, kind: String, expected: ImageFile) {
        val file = file(id, kind)
        val part = part(file)
        if (!part.exists() && read(id, kind, expected.type) == expected) return
        if (part.length() != expected.size || sha(part) != expected.sha) { part.delete(); throw BadInput("a imagem chegou diferente") }
        RandomAccessFile(part, "rw").use { it.fd.sync() }
        if (!part.renameTo(file)) throw IOException("a imagem não foi para o lugar")
    }

    /** O que está no disco agora, lido de novo; null se o arquivo sumiu. */
    fun read(id: String, kind: String, type: String): ImageFile? = file(id, kind).takeIf(File::isFile)?.let { ImageFile(it.length(), sha(it), type) }

    /** Um pedaço da imagem; vazio no fim dela. */
    fun block(id: String, kind: String, offset: Long): ByteArray {
        val file = file(id, kind)
        if (!file.isFile) throw IOException("a imagem sumiu")
        return RandomAccessFile(file, "r").use {
            if (offset < 0 || offset > it.length()) throw BadInput("fora da imagem")
            it.seek(offset)
            ByteArray(minOf(MAX_BLOCK.toLong(), it.length() - offset).toInt()).also(it::readFully)
        }
    }

    fun delete(id: String) { for (kind in listOf(FULL, THUMB)) file(id, kind).let { it.delete(); part(it).delete() } }

    fun keepOnly(ids: List<String>) {
        val known = ids.flatMap { id -> listOf(file(id, FULL).name, file(id, THUMB).name) }.toSet()
        dir.listFiles()?.filter { it.name !in known }?.forEach { it.delete() }
    }

    private fun sha(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) { val n = input.read(buffer); if (n < 0) break; digest.update(buffer, 0, n) }
        }
        return hex(digest.digest())
    }
    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

    companion object {
        const val FULL = "full"
        const val THUMB = "thumb"
        const val MAX_BLOCK = 512 * 1024
    }
}
