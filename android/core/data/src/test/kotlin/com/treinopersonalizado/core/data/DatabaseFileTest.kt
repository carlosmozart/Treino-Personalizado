package com.treinopersonalizado.core.data

import android.database.sqlite.SQLiteDatabase
import androidx.room.testing.MigrationTestHelper
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** O arquivo do banco: criação, esquema versionado e o que acontece quando ele não abre. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class DatabaseFileTest {
    @get:Rule
    val helper = MigrationTestHelper(InstrumentationRegistry.getInstrumentation(), TrainingDatabase::class.java)

    private fun water(gateway: DataGateway, attempt: String, revision: Long) = gateway.call("send", apply(attempt, revision, put("root", "", JSONObject()), put("water", "2026-10-01", 700))) as JSONObject

    /**
     * Cada versão que já saiu precisa abrir na de hoje com o conteúdo dela. Hoje só existe a 1. Ao criar a 2,
     * este laço exige a migração e o esquema da 1 em schemas/.
     */
    @Test
    fun todaVersaoLancadaAbreNaDeHojeComOConteudo() {
        for (version in 1..TrainingDatabase.VERSION) {
            // caminho inteiro: no Windows, o Room não reconhece o nome curto
            val name = context.getDatabasePath("versao-$version.db").path
            helper.createDatabase(name, version).use {
                it.execSQL("INSERT INTO state (id, revision) VALUES (1, 41)")
                it.execSQL("INSERT INTO record (category, id, position, date, json) VALUES ('root', '', 0, NULL, '{\"schemaVersion\":1}')")
                it.execSQL("INSERT INTO workout (id, workoutId, position, date) VALUES ('w', 'w', 0, '2026-10-01')")
                it.execSQL("INSERT INTO workout_exercise (id, workoutRow, position, movementId, exerciseKey, name, mode) VALUES ('w/0', 'w', 0, 'mov:supino', 'supino', 'Supino', 'reps')")
                it.execSQL("INSERT INTO workout_set (workoutExerciseId, position, reps, weightG) VALUES ('w/0', 0, 8, 42500)")
            }
            val db = openTest(name)
            val page = DataGateway(RoomDataRepository(db)).call("page", JSONObject().put("limit", 10)) as JSONObject
            assertEquals(41L, page.getLong("revision"))
            assertEquals(
                canonical(JSONObject("""{"id":"w","date":"2026-10-01","entries":[{"key":"supino","name":"Supino","mode":"reps","sets":[{"reps":8,"weight":42.5}]}]}""")),
                canonical(page.getJSONArray("records").getJSONObject(1).get("v"))
            )
            db.close()
        }
    }

    @Test
    fun arquivoDanificadoFicaNoLugar() {
        val file = context.getDatabasePath("danificado.db").apply { parentFile!!.mkdirs(); writeBytes(ByteArray(8192) { (it * 31).toByte() }) }
        val before = file.readBytes()
        val db = openTest("danificado.db")
        val gateway = DataGateway(RoomDataRepository(db))
        assertThrows(Exception::class.java) { gateway.call("page", JSONObject().put("limit", 10)) }
        assertEquals("UNAVAILABLE", water(gateway, "gravar-0001", 0).getString("code"))
        db.close()
        assertTrue(file.exists())
        assertArrayEquals(before, file.readBytes())
    }

    @Test
    fun bancoDeVersaoMaisNovaNaoEApagado() {
        openTest("novo.db").let { assertTrue(water(DataGateway(RoomDataRepository(it)), "gravar-0001", 0).getBoolean("ok")); it.close() }
        val path = context.getDatabasePath("novo.db").path
        SQLiteDatabase.openDatabase(path, null, SQLiteDatabase.OPEN_READWRITE).use { it.version = 99 }
        val db = openTest("novo.db")
        val answer = water(DataGateway(RoomDataRepository(db)), "gravar-0002", 1)
        assertTrue(answer.toString(), !answer.getBoolean("ok"))
        db.close()
        SQLiteDatabase.openDatabase(path, null, SQLiteDatabase.OPEN_READWRITE).use { file ->
            assertEquals(99, file.version)
            file.rawQuery("SELECT json FROM record WHERE category = 'water'", null).use { it.moveToFirst(); assertEquals("700", it.getString(0)) }
        }
    }
}
