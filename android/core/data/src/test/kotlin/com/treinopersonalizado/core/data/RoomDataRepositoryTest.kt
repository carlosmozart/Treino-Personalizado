package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.DataContract
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], manifest = Config.NONE)
class RoomDataRepositoryTest {
    private lateinit var db: TrainingDatabase
    private lateinit var gateway: DataGateway

    @Before
    fun open() {
        db = openTest("teste.db")
        gateway = DataGateway(RoomDataRepository(db))
    }

    @After
    fun close() = db.close()

    private fun send(request: JSONObject) = gateway.call("send", request) as JSONObject
    private fun code(r: JSONObject) = if (r.getBoolean("ok")) "ok ${r.getLong("revision")}" else "${r.getString("code")} ${r.getLong("revision")}"
    private fun start() = assertEquals("ok 1", code(send(apply("inicio-0001", 0, put("root", "", JSONObject()), put("workouts", "a", workout("a", "2026-10-01")), put("water", "2026-10-01", 500)))))

    @Test
    fun umaMudancaRuimDesfazOPedidoInteiro() {
        start()
        val before = allPages(gateway)
        val bad = listOf(
            JSONObject().put("c", "workouts").put("id", "nada").put("del", true),
            JSONObject().put("c", "workouts").put("id", "nada").put("after", JSONObject.NULL),
            put("workouts", "b", workout("b", "2026-10-02")).put("after", "nada"),
            put("workouts", "b", JSONObject().put("id", "b")),
            put("plans", "p", JSONObject().put("name", "sem dias")),
            put("segredo", "x", 1)
        )
        for ((i, change) in bad.withIndex()) {
            assertEquals("caso $i", "BAD_INPUT 1", code(send(apply("ruim-000$i-x", 1, put("water", "2026-10-02", 9), change))))
        }
        assertEquals(before, allPages(gateway))
        // e o banco continua aceitando gravação
        assertEquals("ok 2", code(send(apply("depois-0001", 1, put("water", "2026-10-02", 9)))))
    }

    @Test
    fun oConclusaoQueFalhaNoMeioDeixaORascunho() {
        start()
        val draft = JSONObject().put("name", "draft.save").put("version", 1).put("attemptId", "rascunho-01").put("expectedRevision", 1)
        assertEquals("ok 2", code(send(draft.put("input", JSONObject().put("session", JSONObject().put("id", "s1").put("x", 1))))))
        // o disco enche ao gravar as séries, depois de o treino já ter entrado
        db.openHelper.writableDatabase.execSQL("CREATE TRIGGER cheio BEFORE INSERT ON workout_set BEGIN SELECT RAISE(ABORT, 'cheio'); END")
        val finish = apply("concluir-01", 2, put("workouts", "s1", workout("s1", "2026-10-03")), name = "workout.finish", input = JSONObject().put("sessionId", "s1"))
        val before = allPages(gateway)
        assertEquals("INTERNAL 2", code(send(finish)))
        assertEquals(before, allPages(gateway))
        assertEquals("s1", (gateway.call("draft", JSONObject()) as JSONObject).getJSONObject("session").getString("id"))
        db.openHelper.writableDatabase.execSQL("DROP TRIGGER cheio")
        assertEquals("ok 3", code(send(finish)))
        assertEquals("a repetição não grava de novo", "ok 3", code(send(finish)))
        assertEquals(JSONObject.NULL, (gateway.call("draft", JSONObject()) as JSONObject).get("session"))
    }

    @Test
    fun rascunhoTortoNaoApagaOTreino() {
        val draft = { id: String, input: JSONObject -> JSONObject().put("name", "draft.save").put("version", 1).put("attemptId", id).put("expectedRevision", 1).put("input", input) }
        start()
        assertEquals("ok 2", code(send(draft("rascunho-01", JSONObject().put("session", JSONObject().put("id", "s1"))))))
        assertEquals("BAD_INPUT 2", code(send(draft("rascunho-02", JSONObject()).put("expectedRevision", 2))))
        assertEquals("s1", (gateway.call("draft", JSONObject()) as JSONObject).getJSONObject("session").getString("id"))
    }

    @Test
    fun apagarOPlanoNaoMexeNoHistorico() {
        val plan = JSONObject().put("id", "p1").put("name", "Plano").put("days", JSONObject().put("SEG", JSONObject().put("name", "A").put("exercises", JSONArray().put(JSONObject().put("id", "e1").put("name", "Rosca Direta")))))
        start()
        val done = workout("b", "2026-10-02").put("planId", "p1").put("dayKey", "SEG")
        done.getJSONArray("entries").getJSONObject(0).put("slot", "e1")
        assertEquals("ok 2", code(send(apply("plano-00001", 1, put("plans", "p1", plan), put("workouts", "b", done)))))
        assertEquals(listOf("mov:rosca direta", "mov:supino"), db.dao().movements().map { it.id })
        assertEquals("ok 3", code(send(apply("plano-00002", 2, JSONObject().put("c", "plans").put("id", "p1").put("del", true)))))
        val kept = db.dao().workouts(-1, 10).last()
        assertEquals("p1", kept.planId)
        assertEquals("e1", db.dao().exercises(listOf(kept.id)).single().slot)
        assertEquals("sem dono, o movimento sai", listOf("mov:supino"), db.dao().movements().map { it.id })
    }

    @Test
    fun segundosAjudaEGramas() {
        val plank = workout("t", "2026-10-02", "Prancha", 1, 0.0).apply { getJSONArray("entries").getJSONObject(0).put("mode", "time") }
        val pounds = 95 * 0.45359237
        start()
        assertEquals("ok 2", code(send(apply("unidade-001", 1, put("workouts", "t", plank), put("workouts", "g", workout("g", "2026-10-03", "Barra Fixa Assistida", 1, 22.5)), put("workouts", "l", workout("l", "2026-10-04", sets = 1, weight = pounds))))))
        val sets = db.dao().sets(listOf("t", "g", "l")).associateBy { it.workoutExerciseId.substringBefore('/') }
        assertEquals(8L, sets.getValue("t").seconds)
        assertNull(sets.getValue("t").reps)
        assertEquals(22_500L, sets.getValue("g").weightG)
        assertNull(sets.getValue("g").extra)
        assertEquals(43_091L, sets.getValue("l").weightG)
        assertEquals("o número original fica inteiro", pounds, JSONObject(sets.getValue("l").extra!!).getDouble("weight"), 0.0)
        assertEquals(mapOf("barra fixa assistida" to true, "prancha" to false, "supino" to false), db.dao().movements().associate { it.exerciseKey to it.assisted })
    }

    @Test
    fun pedidoGrandeVaiEmPartesEFaltaDeParteNaoTrocaOsDados() {
        start()
        val stage = { batch: String, part: Int, change: JSONObject -> gateway.call("stage", JSONObject().put("batchId", batch).put("part", part).put("changes", JSONArray().put(change))) }
        stage("lote-1", 0, put("root", "", JSONObject()))
        stage("lote-1", 0, put("root", "", JSONObject()))
        val replace = { id: String, parts: Int -> JSONObject().put("name", "data.replace").put("version", 1).put("attemptId", id).put("expectedRevision", 1).put("input", JSONObject().put("at", "2026-10-10T00:00:00.000Z").put("batchId", "lote-1").put("parts", parts)) }
        val before = allPages(gateway)
        assertEquals("BAD_INPUT 1", code(send(replace("troca-00001", 2))))
        assertEquals(before, allPages(gateway))
        assertEquals("nada foi trocado: não há dados de antes", JSONObject.NULL, gateway.call("previous", JSONObject()))
        stage("lote-1", 1, put("water", "2026-10-09", 1))
        assertEquals("ok 2", code(send(replace("troca-00002", 2))))
        val previous = gateway.call("previous", JSONObject()) as JSONObject
        assertEquals(before, canonical(previous.getJSONArray("records")))
        assertNull(db.dao().staged("lote-1", 0))
        val many = JSONArray((0..DataContract.MAX_CHANGES).map { put("water", "d$it", it) })
        assertThrows(BadInput::class.java) { gateway.call("stage", JSONObject().put("batchId", "x").put("part", 0).put("changes", many)) }
    }

    @Test
    fun pedidoDesconhecidoOuAntigoNaoExecuta() {
        start()
        assertEquals("UNSUPPORTED_VERSION 1", code(send(apply("futuro-0001", 1, name = "data.tudo"))))
        assertEquals("UNSUPPORTED_VERSION 1", code(send(apply("futuro-0002", 1, put("water", "x", 1)).put("version", 2))))
        assertEquals("CONFLICT 1", code(send(apply("antigo-0001", 0, put("water", "x", 1)))))
        assertThrows(BadInput::class.java) { gateway.call("sql", JSONObject()) }
        assertThrows(BadInput::class.java) { gateway.call("page", JSONObject().put("limit", 5000)) }
        assertThrows(BadInput::class.java) { gateway.call("page", JSONObject().put("limit", 5).put("cursor", "x:y")) }
    }

    @Test
    fun milTreinosNaoPesamNumToque() {
        assertEquals("ok 1", code(send(apply("grande-0001", 0, put("root", "", JSONObject())))))
        for (part in 0 until 5) {
            val list = (0 until 200).map { i -> val n = part * 200 + i; put("workouts", "w$n", workout("w$n", "20%02d-%02d-%02d".format(20 + n / 336, 1 + n % 336 / 28, 1 + n % 28), "Exercício ${n % 30}", 15)) }
            assertEquals("ok ${part + 2}", code(send(apply("grande-1$part-0", part + 1L, *list.toTypedArray()))))
        }
        val times = (0 until 20).map { i ->
            val t = System.nanoTime()
            assertEquals("ok ${7 + i}", code(send(apply("toque-%05d".format(i), 6L + i, put("workouts", "novo$i", workout("novo$i", "2026-12-01", sets = 20))))))
            (System.nanoTime() - t) / 1e6
        }.sorted()
        val t = System.nanoTime()
        val first = gateway.call("workouts", JSONObject().put("limit", 30)) as JSONObject
        println("KT11 no computador: gravar um treino com 1.000 no histórico, mediana ${"%.1f".format(times[10])} ms; 30 treinos do histórico ${"%.1f".format((System.nanoTime() - t) / 1e6)} ms")
        assertEquals(30, first.getJSONArray("items").length())
        assertTrue("mediana ${times[10]} ms", times[10] < 250)
    }
}
