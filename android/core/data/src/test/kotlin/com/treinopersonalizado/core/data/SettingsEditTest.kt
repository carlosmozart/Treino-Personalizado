package com.treinopersonalizado.core.data

import android.content.Context
import com.treinopersonalizado.core.bridge.ErrorCode
import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.bridge.OperationResult
import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.ChangeSet
import com.treinopersonalizado.core.records.DataCommand
import com.treinopersonalizado.core.records.DataRepository
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** KT16: uma tela em Kotlin muda um ajuste no banco da página. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class SettingsEditTest {
    private val context: Context = RuntimeEnvironment.getApplication()
    private val file = File(context.filesDir, "ajustes.db")
    private val db = TrainingDatabase.open(context, file.path)
    private val data = RoomDataRepository(db)
    private var count = 0

    @After
    fun close() { db.close(); file.delete() }

    private fun <T> off(work: () -> T): T { var r: Result<T>? = null; Thread { r = runCatching(work) }.apply { start(); join() }; return r!!.getOrThrow() }
    private fun save(vararg changes: JSONObject) = off {
        data.execute(OperationRequest("data.apply", 1, "tentativa-${++count}", data.draft().revision), DataCommand.Apply(ChangeSet.Inline(parseChanges(JSONArray(changes.toList())))))
    }
    private fun put(c: String, id: String, v: Any) = JSONObject().put("c", c).put("id", id).put("v", v)
    private fun edit(on: DataRepository = data) = SettingsEdit(on, { "2026-10-12T13:00:00.000Z" })
    private fun read(c: String, id: String) = off { data.record(c, id).json }

    @Test
    fun trocaSoOTemaECarimba() {
        save(put("settings", "", JSONObject("""{"restSeconds":90,"futuro":{"a":[1,2.5,null]},"weekStart":"seg"}""")), put("sync.deleted", "settings", "2026-01-01T00:00:00.000Z"), put("sync.changed", "profile", "x"))
        assertEquals(ThemeChoice.SYSTEM, off { edit().theme() })
        val result = off { edit().setTheme(ThemeChoice.DARK) }
        assertEquals(2L, (result as OperationResult.Confirmed).revision)
        assertEquals("""{"restSeconds":90,"futuro":{"a":[1,2.5,null]},"weekStart":"seg","theme":"dark"}""", read("settings", ""))
        assertEquals("\"2026-10-12T13:00:00.000Z\"", read("sync.changed", "settings"))
        assertEquals("\"x\"", read("sync.changed", "profile"))
        assertNull(read("sync.deleted", "settings"))
        assertEquals(ThemeChoice.DARK, off { edit().theme() })
    }

    @Test
    fun seAPaginaGravouNoMeioLeDeNovo() {
        save(put("settings", "", JSONObject("""{"restSeconds":90}""")))
        var times = 1
        val busy = object : DataRepository by data {
            override fun execute(request: OperationRequest, command: DataCommand): OperationResult {
                if (times-- > 0) save(put("settings", "", JSONObject("""{"restSeconds":${45 + times}}""")))
                return data.execute(request, command)
            }
        }
        off { edit(busy).setTheme(ThemeChoice.LIGHT) }
        assertEquals("""{"restSeconds":45,"theme":"light"}""", read("settings", ""))
        // sem parar de mudar, desiste sem gravar por cima
        times = 9
        val result = off { edit(busy).setTheme(ThemeChoice.DARK) }
        assertEquals(ErrorCode.CONFLICT, (result as OperationResult.Failed).code)
        assertEquals("""{"restSeconds":51}""", read("settings", ""))
    }

    @Test
    fun semAjustesNaoInventa() {
        assertEquals(ErrorCode.UNAVAILABLE, (off { edit().setTheme(ThemeChoice.DARK) } as OperationResult.Failed).code)
        assertNull(read("settings", ""))
        assertThrows(BadInput::class.java) { off { data.record("outra", "") } }
        save(put("workouts", "w1", JSONObject("""{"id":"w1","date":"2026-10-01","entries":[]}""")), put("workouts", "w2", JSONObject("""{"id":"w2","date":"2026-10-02","entries":[]}""")))
        assertEquals("w2", JSONObject(read("workouts", "w2")!!).getString("id"))
        assertEquals("w1", JSONObject(read("workouts", "w1")!!).getString("id"))
    }
}
