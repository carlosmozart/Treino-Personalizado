package com.treinopersonalizado.core.data

import android.content.Context
import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.records.ChangeSet
import com.treinopersonalizado.core.records.DataCommand
import com.treinopersonalizado.core.training.CalendarDay
import com.treinopersonalizado.core.training.CalendarMonth
import com.treinopersonalizado.core.training.History
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** KT17: grava no Room o que a página gravaria e confere cada texto com o dela (history-view.test.ts). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class HistoryReaderTest {
    private val context: Context = RuntimeEnvironment.getApplication()

    private fun view(h: History) = JSONArray(h.months.map { m ->
        JSONObject().put("heading", m.heading).put("workouts", JSONArray(m.workouts.map { w ->
            JSONObject().put("id", w.id).put("title", h.title(w)).put("meta", h.meta(w)).put("heart", h.heart(w) ?: JSONObject.NULL).put("entries", JSONArray(h.entries(w).map { e ->
                JSONObject().put("name", e.name).put("text", e.text).put("notes", JSONArray(e.notes)).put("sets", JSONArray(e.sets.map { s ->
                    JSONObject().put("text", s.text).put("warmup", s.warmup).put("trend", s.trend?.wire ?: JSONObject.NULL).put("record", s.record)
                }))
            }))
        })).put("activities", JSONArray(m.activities.map { JSONObject().put("title", it.title).put("when", it.whenText) }))
    })

    private fun view(c: CalendarMonth) = JSONObject().put("month", c.month).put("title", c.title).put("summary", c.summary).put("back", c.back).put("forward", c.forward)
        .put("letters", JSONArray(c.letters)).put("weeks", JSONArray(c.weeks.map { w -> JSONArray(w.map { d -> d?.let(::view) ?: JSONObject.NULL }) }))

    private fun view(d: CalendarDay) = JSONObject().put("date", d.date).put("day", d.day).put("future", d.future).put("today", d.today).put("workouts", JSONArray(d.workouts.map { it.id }))
        .put("activities", JSONArray(d.activities.map { it.id })).put("title", d.title).put("metric", d.metric).put("activity", d.activity).put("label", d.label)

    @Test
    fun igualAoDaPagina() {
        val example = JSONObject(File("../../../app/src/storage/fixtures/history-view.json").readText())
        val file = File(context.filesDir, "historico.db")
        val db = TrainingDatabase.open(context, file.path)
        var got: Result<History>? = null
        Thread {
            got = runCatching {
                val data = RoomDataRepository(db)
                assertEquals("vazio", 0, HistoryReader.read(data).months.size)
                data.execute(OperationRequest("data.apply", 1, "tentativa-1", data.draft().revision), DataCommand.Apply(ChangeSet.Inline(parseChanges(example.getJSONArray("records")))))
                // mais de uma página de registros antes e no meio dos treinos
                val water = JSONArray(List(DataPages) { JSONObject().put("c", "water").put("id", "dia-$it").put("v", 1) })
                data.execute(OperationRequest("data.apply", 1, "tentativa-2", data.draft().revision), DataCommand.Apply(ChangeSet.Inline(parseChanges(water))))
                HistoryReader.read(data)
            }
        }.apply { start(); join() }
        db.close(); file.delete()
        val want = example.getJSONArray("view")
        val mine = view(got!!.getOrThrow())
        assertEquals(want.length(), mine.length())
        for (i in 0 until want.length()) assertEquals(canonical(want.get(i)), canonical(mine.get(i)))
        val calendar = example.getJSONArray("calendar")
        for (i in 0 until calendar.length()) calendar.getJSONObject(i).let { assertEquals(canonical(it), canonical(view(got!!.getOrThrow().calendar(it.getString("month"), example.getString("today"))))) }
        assertTrue(got!!.getOrThrow().lines().none { "pegada" in it })
    }

    private companion object { const val DataPages = 195 }
}
