package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.BadInput
import java.io.File
import java.io.IOException
import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** KT13: a troca de base e o que acontece quando ela é cortada ou o banco não abre. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class AppBaseTest {
    private lateinit var root: File
    private lateinit var base: AppBase
    private var count = 0
    private val line = Executors.newSingleThreadExecutor()
    private val note get() = File(root, "estado.json")

    private fun <T> onLine(work: () -> T): T = try { line.submit(Callable { work() }).get() } catch (e: ExecutionException) { throw e.cause!! }
    private fun call(method: String, vararg input: Pair<String, Any>) = onLine { base.call(method, JSONObject(input.toMap())) }
    private fun state() = onLine { base.status().let { "${it.base.wire} ${it.migration.wire}" } }

    @Before
    fun start() { root = File(context.filesDir, "base-teste"); root.deleteRecursively(); reopen() }

    @After
    fun stop() { onLine { base.close() }; line.shutdown() }

    /** O app fechado e aberto: só vale o que está no disco. */
    private fun reopen(maySwitch: Boolean = true) {
        if (::base.isInitialized) onLine { base.close() }
        base = AppBase(context, root, maySwitch, { "geracao-${"%04d".format(++count)}" }, { Long.MAX_VALUE }) { from, to -> java.nio.file.Files.move(from.toPath(), to.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING); true }
    }

    private val image = ByteArray(700) { (it * 7).toByte() }
    private fun sha(bytes: ByteArray) = java.security.MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private fun fill(water: Int = 700): String {
        val g = (call("begin", "source" to "a$water", "bytes" to 10) as JSONObject).getString("generation")
        val sent = onLine { base.call("send", apply("$g-dados", 0, put("root", "", JSONObject().put("schemaVersion", 1)), put("water", "2026-10-01", water), put("workouts", "w1", workout("w1", "2026-10-01"))).put("generation", g)) } as JSONObject
        assertTrue(sent.toString(), sent.getBoolean("ok"))
        photo(g)
        return g
    }
    private fun photo(g: String, id: String = "f1") {
        call("photoBlock", "generation" to g, "id" to id, "kind" to "full", "offset" to 0, "data" to android.util.Base64.encodeToString(image, android.util.Base64.NO_WRAP))
        call("photo", "generation" to g, "id" to id, "meta" to JSONObject().put("date", "2026-10-01").put("futuro", 1), "full" to JSONObject().put("size", 700).put("sha", sha(image)).put("type", "image/jpeg"))
    }
    private fun promote(g: String) = call("promote", "generation" to g, "at" to "2026-10-12T13:00:00.000Z")
    private fun water() = (call("page", "limit" to 200) as JSONObject).getJSONArray("records").let { a -> (0 until a.length()).map(a::getJSONObject).first { it.getString("c") == "water" }.getInt("v") }
    private fun destroyDatabase() {
        onLine { base.close() }
        File(root, "room").listFiles()!!.filter { it.name.startsWith("treino.db") }.forEach { it.writeBytes(ByteArray(8192) { n -> (n * 31).toByte() }) }
        reopen()
    }

    @Test
    fun trocaValeDepoisDeReabrirEContinuaGravando() {
        assertEquals("indexeddb none", state())
        val g = fill()
        assertEquals("indexeddb running", state())
        reopen()
        assertEquals("a cópia pela metade não vale", "indexeddb running", state())
        promote(g)
        promote(g)
        assertEquals("room done", state())
        assertThrows(BadInput::class.java) { call("begin", "source" to "outra", "bytes" to 10) }
        assertThrows(BadInput::class.java) { call("end") }
        assertThrows(BadInput::class.java) { promote("outra") }
        // o app oficial não troca, mas uma troca feita vale
        reopen(maySwitch = false)
        assertEquals("room done", state())
        val sent = onLine { base.call("send", apply("depois-0001", 1, put("water", "2026-10-01", 900))) } as JSONObject
        assertEquals(sent.toString(), 2L, sent.getLong("revision"))
        reopen()
        assertEquals(900, water())
        assertEquals(2L, onLine { base.status().revision })
    }

    @Test
    fun appOficialNaoTroca() {
        reopen(maySwitch = false)
        assertThrows(BadInput::class.java) { call("begin", "source" to "a", "bytes" to 10) }
        assertEquals("indexeddb none", state())
        assertFalse(root.exists())
    }

    @Test
    fun cancelarAntesDeValerNaoDeixaNada() {
        val g = fill()
        call("end")
        assertEquals("indexeddb none", state())
        assertThrows(BadInput::class.java) { promote(g) }
    }

    /** O processo morre entre anotar, gravar a ativação e anotar de novo. */
    @Test
    fun cortadaEmCadaPassoDaPromocao() {
        val g = fill()
        // anotou e morreu antes da transação
        note.writeText("""{"stage":"PROMOTING","generation":"$g","replacing":false}""")
        reopen()
        assertEquals("indexeddb running", state())
        assertFalse(note.exists())
        // a transação foi, a última anotação não
        promote(g)
        onLine { base.close() }
        note.writeText("""{"stage":"PROMOTING","generation":"$g","replacing":false}""")
        reopen()
        assertEquals("room done", state())
        assertTrue(note.readText().contains("ACTIVE"))
    }

    @Test
    fun imagemQueSumiuBarraATroca() {
        val g = fill()
        File(root, "room/fotos").listFiles()!!.forEach { it.delete() }
        assertThrows(IOException::class.java) { promote(g) }
        assertEquals("indexeddb running", state())
    }

    @Test
    fun bancoAtivoQueNaoAbreNuncaVoltaAoIndexedDb() {
        promote(fill())
        destroyDatabase()
        assertEquals("room failed", state())
        for (method in listOf("begin", "end", "send", "promote")) assertThrows(method, Exception::class.java) { call(method, "source" to "a", "bytes" to 1, "generation" to "x", "at" to "x") }
        val name = File(root, "room/treino.db")
        assertTrue(name.delete())
        reopen()
        assertEquals("sumiu", "room failed", state())
        assertFalse("não cria um vazio", name.exists())
        File(root, "room").deleteRecursively()
        assertEquals("a pasta sumiu", "room failed", state())
        note.writeText("{pela metade")
        assertEquals("anotação ilegível", "room failed", state())
    }

    @Test
    fun recuperarPorBackupGuardaOBancoAntigo() {
        promote(fill())
        assertThrows("a base está boa", BadInput::class.java) { call("setAside") }
        destroyDatabase()
        call("setAside")
        assertTrue(File(root, "separado-1/treino.db").exists())
        reopen()
        assertEquals("ainda sem base", "room failed", state())
        val g = fill(500)
        reopen()
        assertEquals("a cópia nova ainda não vale", "room failed", state())
        call("setAside")
        assertFalse("a cópia nova não é separada", File(root, "separado-2").exists())
        // cortada antes da transação: continua em recuperação, não volta ao IndexedDB
        note.writeText("""{"stage":"PROMOTING","generation":"$g","replacing":true}""")
        reopen()
        assertEquals("room failed", state())
        promote(g)
        assertEquals("room done", state())
        assertEquals(500, water())
    }

    /** Os arquivos do Android sumiram e só a página lembra do Room: separar já basta para o IndexedDB não voltar. */
    @Test
    fun recuperarSemAnotacaoNoAppOficial() {
        reopen(maySwitch = false)
        call("setAside")
        assertEquals("room failed", state())
        promote(fill())
        assertEquals("room done", state())
    }

    @Test
    fun fotosDaBaseAtiva() {
        promote(fill())
        assertEquals("""{"size":700,"type":"image/jpeg"}""", (call("photoList") as JSONArray).getJSONObject(0).getJSONObject("full").toString().replace("\\/", "/"))
        fun read(id: String, offset: Int) = android.util.Base64.decode((call("photoRead", "id" to id, "kind" to "full", "offset" to offset) as JSONObject).getString("data"), 0)
        assertEquals(sha(image), sha(read("f1", 0)))
        assertEquals(0, read("f1", 700).size)
        call("photoMeta", "id" to "f1", "meta" to JSONObject().put("date", "2026-10-02").put("futuro", 1))
        assertEquals("""{"futuro":1,"date":"2026-10-02"}""", (call("photoList") as JSONArray).getJSONObject(0).getJSONObject("meta").toString())
        photo("", "f2")
        call("photoDelete", "id" to "f1")
        // sobra de uma gravação cortada
        call("photoBlock", "id" to "f3", "kind" to "full", "offset" to 0, "data" to "AAAA")
        assertEquals(2, File(root, "room/fotos").listFiles()!!.size)
        reopen()
        assertEquals("room done", state())
        // o Windows ainda lista por um instante o nome do que já apagou
        assertEquals(1, File(root, "room/fotos").listFiles()!!.count { it.exists() })
        assertEquals(sha(image), sha(read("f2", 0)))
        assertThrows(IOException::class.java) { read("f1", 0) }
    }
}
