package com.treinopersonalizado.app

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.OutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Gravar no lugar escolhido, intervalo do relógio e origem da atualização: sem Android. */
class NativeRulesTest {
    @get:Rule val folder = TemporaryFolder()

    /** Um arquivo no lugar escolhido, que pode encher depois de `room` bytes na primeira gravação. */
    private class Place(var content: ByteArray?, private val room: Int = Int.MAX_VALUE, private val readable: Boolean = true) : DocumentTarget {
        private var writes = 0
        override fun read() = if (readable) content?.let(::ByteArrayInputStream) else null
        override fun delete() { content = null }
        override fun write(): OutputStream {
            val limit = if (writes++ == 0) room else Int.MAX_VALUE
            content = ByteArray(0)
            return object : ByteArrayOutputStream() {
                override fun write(b: ByteArray, off: Int, len: Int) {
                    if (size() + len > limit) throw IOException("ENOSPC")
                    super.write(b, off, len)
                    content = toByteArray()
                }
            }
        }
    }

    private val new = ByteArray(200_000) { (it % 251).toByte() }
    private val old = ByteArray(150_000) { (it % 17).toByte() }
    private fun save(place: Place) {
        val copy = File(folder.root, "anterior.tmp")
        try { DocumentWriter.replace(folder.newFile().apply { writeBytes(new) }, place, copy) } finally { assertFalse(copy.exists()) }
    }

    @Test
    fun gravaArquivoNovoEPorCimaDeOutro() {
        for (before in listOf(ByteArray(0), old)) assertTrue(new.contentEquals(Place(before).also(::save).content))
    }

    @Test
    fun semEspacoOBackupAntigoVolta() {
        val place = Place(old, room = 100_000)
        assertThrows(IOException::class.java) { save(place) }
        assertTrue(old.contentEquals(place.content))
    }

    @Test
    fun semEspacoOArquivoNovoCortadoEApagado() {
        val place = Place(ByteArray(0), room = 100_000)
        assertThrows(IOException::class.java) { save(place) }
        assertNull(place.content)
    }

    @Test
    fun destinoQueNaoDeixaLerNaoEApagado() {
        val place = Place(old, room = 100_000, readable = false)
        assertThrows(IOException::class.java) { save(place) }
        assertNotNull(place.content)
    }

    @Test
    fun intervaloDoRelogio() {
        val r = HealthRange.parse("2026-12-23T20:00:00.000Z", "2026-12-23T21:00:00.000Z")!!
        assertEquals(3_600_000L, r.end.toEpochMilli() - r.start.toEpochMilli())
        for ((a, b) in listOf(null to "2026-12-23T21:00:00Z", "ontem" to "2026-12-23T21:00:00Z", "2026-12-23T21:00:00Z" to "2026-12-23T21:00:00Z", "2026-12-23T21:00:00Z" to "2026-12-23T20:00:00Z"))
            assertNull("$a..$b", HealthRange.parse(a, b))
    }

    @Test
    fun atualizacaoSoDasReleasesDesteRepositorio() {
        val base = "https://github.com/carlosmozart/Treino-Personalizado/releases"
        val api = "https://api.github.com/repos/carlosmozart/Treino-Personalizado/releases/assets"
        assertTrue(UpdateRules.allowed("$base/download/v3.43.0/treino-personalizado-v3.43.0.apk"))
        assertTrue(UpdateRules.allowed("$api/123456"))
        for (url in listOf(
            "http://github.com/carlosmozart/Treino-Personalizado/releases/download/v3/a.apk",
            "https://github.com/outra/Treino-Personalizado/releases/download/v3/a.apk",
            "https://github.com.exemplo.test/carlosmozart/Treino-Personalizado/releases/download/v3/a.apk",
            "$base/download/../../../../outra/repo/releases/download/v3/a.apk",
            "$base/download/v3/a.zip", "$api/123/../456", ""
        )) assertFalse(url, UpdateRules.allowed(url))
        assertTrue(UpdateRules.validHash("a1".repeat(32)))
        for (hash in listOf("", "a1".repeat(31), "g1".repeat(32), "A1".repeat(32))) assertFalse(UpdateRules.validHash(hash))
    }
}
