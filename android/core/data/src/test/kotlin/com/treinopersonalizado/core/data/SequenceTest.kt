package com.treinopersonalizado.core.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * O que a store fez nos testes do TypeScript, chamada por chamada, no Room de verdade: as respostas têm de ser
 * as mesmas. Android 7 e 15, porque o SQLite de um é bem mais antigo que o do outro.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class SequenceTest {
    @Test
    fun oRoomRespondeIgualAoTypeScript() {
        val steps = sequence("room-sequence.json")
        assertTrue(steps.length() > 40)
        var db = openTest("sequencia.db")
        for (i in 0 until steps.length()) {
            // fechar e abrir no caminho não muda nada
            if (i % 9 == 8) { db.close(); db = openTest("sequencia.db") }
            val step = steps.getJSONObject(i)
            val output = DataGateway(RoomDataRepository(db)).call(step.getString("method"), step.getJSONObject("input"))
            // sem resposta, o TypeScript grava {}
            val got = if (output == JSONObject.NULL && step.opt("output") is JSONObject) JSONObject() else output
            assertEquals("passo $i (${step.getString("method")})", canonical(step.get("output")), canonical(got))
        }
        db.close()
    }
}
