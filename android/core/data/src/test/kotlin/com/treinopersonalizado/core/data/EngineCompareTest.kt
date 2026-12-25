package com.treinopersonalizado.core.data

import java.io.File
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** O pedido e as respostas da página (engine-compare.test.ts), com dados fictícios: o Android responde igual. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class EngineCompareTest {
    @Test
    fun respondeIgualAPagina() {
        val file = JSONObject(File(System.getProperty("training.cases"), "gerados/motor.json").readText())
        val got = EngineCompare.answer(file.getJSONObject("ask"))
        val want = file.getJSONObject("answers")
        for (key in listOf("openings", "measures", "sessions", "rewards", "plans")) {
            val a = want.getJSONArray(key)
            val b = got.getJSONArray(key)
            assertEquals(a.length(), b.length())
            for (i in 0 until a.length()) assertEquals("$key $i", canonical(a.get(i)), canonical(JSONObject("{\"v\":${b.get(i)}}").get("v")))
        }
        // cada resposta é um texto JSON; a ordem dos campos não conta
        val files = want.getJSONArray("exchange")
        assertEquals(files.length(), got.getJSONArray("exchange").length())
        for (i in 0 until files.length()) {
            fun read(o: JSONObject) = canonical(JSONObject("{\"v\":${o.getJSONArray("exchange").getString(i)}}").get("v"))
            assertEquals("exchange $i", read(want), read(got))
        }
        assertEquals(want.get("deload"), got.get("deload"))
        val queries = want.getJSONObject("queries")
        assertTrue(queries.length() > 15)
        for (key in queries.keys()) assertEquals(key, canonical(queries.get(key)), canonical(JSONObject("{\"v\":${JSONObject.wrap(got.getJSONObject("queries").get(key)).let { if (it is String) JSONObject.quote(it) else it }}}").get("v")))
    }
}
