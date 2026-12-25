package com.treinopersonalizado.app

import com.treinopersonalizado.core.bridge.BridgeContract
import java.io.File
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** O que atravessa a ponte é exatamente o exemplo que o TypeScript lê. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], application = android.app.Application::class)
class NativeCorePluginTest {
    private val contract = JSONObject(File("../../app/src/platform/fixtures/native-bridge.json").readText())

    @Test
    fun numerosDosAvisosDoDescanso() {
        val ids = contract.getJSONObject("restNotificationIds")
        assertEquals(ids.getInt("countdown"), RestTimer.COUNTDOWN_ID)
        assertEquals(ids.getInt("alert"), RestTimer.ALERT_ID)
    }

    @Test
    fun marcasDoRoteiroExistemNoCodigo() {
        val dir = File("src/main/java/com/treinopersonalizado/app")
        val code = listOf("RestTimer.java", "BackupFilePlugin.java", "AboutModel.kt").joinToString("\n") { File(dir, it).readText() }
        val marks = contract.getJSONArray("journalMarks")
        for (i in 0 until marks.length()) {
            val mark = marks.getString(i)
            // as dos botões são montadas: "rest." + botão + ".locked"
            val built = Regex("rest\\.(minus|plus|skip)\\.locked").matches(mark) && code.contains("\"rest.\" + what.name()") && code.contains("\".locked\"")
            org.junit.Assert.assertTrue(mark, built || code.contains("\"$mark\""))
        }
    }

    @Test
    fun respostaIgualAoExemploDoContrato() {
        val example = contract.getJSONObject("describe")
        val got = NativeCorePlugin.toJson(BridgeContract.describe(36))
        assertEquals(example.keys().asSequence().toSet(), got.keys().asSequence().toSet())
        for (key in example.keys()) {
            val list = example.optJSONArray(key) ?: run { assertEquals(key, example.get(key).toString(), got.get(key).toString()); null } ?: continue
            assertEquals(List(list.length()) { list.getString(it) }.sorted(), List(got.getJSONArray(key).length()) { got.getJSONArray(key).getString(it) }.sorted())
        }
    }
}
