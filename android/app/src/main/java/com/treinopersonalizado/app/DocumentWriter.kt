package com.treinopersonalizado.app

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** O lugar que a pessoa escolheu para guardar o arquivo (Downloads, Drive, pen drive...). */
interface DocumentTarget {
    fun read(): InputStream?
    fun write(): OutputStream?
    fun delete()
}

/**
 * Grava o arquivo no lugar escolhido sem estragar o que já estava lá (KT10). A pessoa pode escolher um
 * backup antigo para substituir: abrir para gravar já o esvazia, e uma falha no meio (sem espaço, Drive
 * fora do ar) deixava os dois perdidos. O antigo é copiado antes e volta em caso de erro; o arquivo que
 * acabou de ser criado é apagado, para não sobrar um backup cortado com cara de bom. Devolve o tamanho
 * do que foi substituído (0 = arquivo novo; null = o destino não deixou ler).
 */
object DocumentWriter {
    @JvmStatic
    @Throws(IOException::class)
    fun replace(source: File, target: DocumentTarget, oldCopy: File): Long? {
        val oldSize = saveOld(target, oldCopy)
        try {
            val written = (target.write() ?: throw IOException("destino indisponível")).use { out ->
                source.inputStream().use { it.copyTo(out, BUFFER) }
            }
            if (written != source.length()) throw IOException("o arquivo ficou incompleto")
            return oldSize
        } catch (e: Exception) {
            undo(target, oldCopy, oldSize)
            throw e
        } finally {
            oldCopy.delete()
        }
    }

    /** O tamanho do que já existia (0 = arquivo novo), ou null se o destino não deixa ler. */
    private fun saveOld(target: DocumentTarget, oldCopy: File): Long? {
        val input = try { target.read() } catch (e: Exception) { null } ?: return null
        return try {
            input.use { from -> oldCopy.outputStream().use { from.copyTo(it, BUFFER) } }
        } catch (e: Exception) {
            // sem a cópia do antigo não dá para desfazer: melhor nem começar
            oldCopy.delete()
            throw IOException("não deu para proteger o arquivo que já existia", e)
        }
    }

    private fun undo(target: DocumentTarget, oldCopy: File, oldSize: Long?) {
        try {
            if (oldSize == 0L) target.delete()
            else if (oldSize != null) target.write()?.use { out -> oldCopy.inputStream().use { it.copyTo(out, BUFFER) } }
        } catch (e: Exception) {
            // o erro que importa para a pessoa é o da gravação
        }
    }

    private const val BUFFER = 64 * 1024
}
