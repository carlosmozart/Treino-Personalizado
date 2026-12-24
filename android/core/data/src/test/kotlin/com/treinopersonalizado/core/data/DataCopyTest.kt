package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.bridge.ErrorCode
import com.treinopersonalizado.core.records.BadInput
import java.io.File
import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** KT12: o ensaio da cópia no Room e nos arquivos de verdade. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class DataCopyTest {
    private lateinit var root: File
    private lateinit var copy: DataCopy
    private var free = Long.MAX_VALUE
    private var count = 0
    private val line = Executors.newSingleThreadExecutor()

    /** Fora da linha principal, como o plugin. */
    private fun ask(method: String, input: JSONObject): Any =
        try { line.submit(Callable { copy.call(method, input) }).get() } catch (e: ExecutionException) { throw e.cause!! }

    @Before
    fun start() { root = File(context.noBackupFilesDir, "ensaio-teste"); reopen() }

    @After
    fun stop() { copy.close(); line.shutdown() }

    /** O app fechado e aberto: só vale o que está no disco. */
    private fun reopen() {
        if (::copy.isInitialized) copy.close()
        copy = DataCopy(context, root, { "geracao-${"%04d".format(++count)}" }, { free })
    }

    private fun begin(source: String = "a", bytes: Long = 10) = ask("begin", JSONObject().put("source", source).put("bytes", bytes)) as JSONObject
    private fun call(generation: String, method: String, vararg input: Pair<String, Any>) =
        ask(method, JSONObject().put("generation", generation).also { o -> input.forEach { (k, v) -> o.put(k, v) } })

    /** As chamadas do ensaio do TypeScript, com o app fechando no caminho: as respostas têm de ser as mesmas. */
    @Test
    fun respondeIgualAoTypeScript() {
        val steps = sequence("copy-sequence.json")
        assertTrue(steps.length() > 150)
        for (i in 0 until steps.length()) {
            if (i % 11 == 10) reopen()
            val step = steps.getJSONObject(i)
            val method = step.getString("method")
            val got = ask(method, step.getJSONObject("input"))
            // o espaço usado depende do SQLite
            for (o in listOf(got, step.get("output"))) (o as? JSONObject)?.remove("peakBytes")
            assertEquals("passo $i ($method)", canonical(step.get("output")), canonical(got))
        }
        assertFalse("a cópia foi apagada", root.exists())
    }

    @Test
    fun imagemEmBlocosPodeRepetirENaoSaiDaPasta() {
        val g = begin().getString("generation")
        val id = "../../../fora"
        val bytes = ByteArray(700) { (it * 7).toByte() }
        fun block(from: Int, to: Int) = call(g, "photoBlock", "id" to id, "kind" to "full", "offset" to from, "data" to android.util.Base64.encodeToString(bytes.copyOfRange(from, to), android.util.Base64.NO_WRAP))
        block(0, 300)
        block(300, 600)
        block(300, 600)
        assertThrows("buraco no meio", BadInput::class.java) { block(650, 700) }
        val sha = java.security.MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
        fun done(size: Int, sum: String) = call(g, "photo", "id" to id, "meta" to JSONObject().put("date", "2026-10-01"), "full" to JSONObject().put("size", size).put("sha", sum).put("type", "image/jpeg"))
        block(600, 700)
        done(700, sha)
        done(700, sha)
        val saved = { (call(g, "photos") as JSONArray).getJSONObject(0) }
        assertEquals(sha, saved().getJSONObject("full").getString("sha"))
        val files = File(root, "fotos").listFiles()!!.map { it.name }
        assertTrue(files.toString(), files.size == 1 && files[0].matches(Regex("[0-9a-f]{64}\\.full")))
        // o arquivo sumiu ou mudou depois: a leitura mostra o que está no disco, não o que foi anotado
        File(root, "fotos/${files[0]}").appendText("x")
        assertNotEquals(sha, saved().getJSONObject("full").getString("sha"))
        File(root, "fotos/${files[0]}").delete()
        assertEquals(JSONObject.NULL, saved().get("full"))
        block(0, 300)
        assertThrows("chegou pela metade", BadInput::class.java) { done(700, sha) }
    }

    @Test
    fun continuaSoComAMesmaOrigemEUmaGeracaoVelhaNaoMexeNaNova() {
        val first = begin().getString("generation")
        call(first, "stage", "batchId" to "lote", "part" to 0, "changes" to JSONArray().put(put("root", "", JSONObject())))
        reopen()
        assertEquals("$first true", begin().let { "${it.getString("generation")} ${it.getBoolean("resumed")}" })
        assertEquals("[0]", call(first, "staged", "batchId" to "lote").toString())
        val second = begin("outra origem")
        assertFalse(second.getBoolean("resumed"))
        assertThrows(BadInput::class.java) { call(first, "page", "limit" to 10) }
        assertEquals("[]", call(second.getString("generation"), "staged", "batchId" to "lote").toString())
    }

    @Test
    fun bancoProvisorioDanificadoRecomecaDoZero() {
        val first = begin().getString("generation")
        call(first, "page", "limit" to 10)
        copy.close()
        root.listFiles()!!.filter { it.name.startsWith("treino.db") }.forEach { it.writeBytes(ByteArray(8192) { n -> (n * 31).toByte() }) }
        reopen()
        val again = begin()
        assertFalse(again.getBoolean("resumed"))
        assertEquals("ok", (call(again.getString("generation"), "check") as JSONObject).getString("integrity"))
        File(root, "geracao.json").writeText("{pela metade")
        reopen()
        assertFalse(begin().getBoolean("resumed"))
    }

    @Test
    fun semEspacoNaoComeca() {
        free = DataCopy.MARGIN + 99
        val e = assertThrows(NoSpace::class.java) { begin(bytes = 100) }
        assertEquals(ErrorCode.NO_SPACE, errorCodeOf(e))
        free = DataCopy.MARGIN + 100
        begin(bytes = 100)
        ask("end", JSONObject())
        assertFalse(root.exists())
        ask("end", JSONObject())
    }
}
