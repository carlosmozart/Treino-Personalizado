package com.treinopersonalizado.core.data

import android.content.Context
import com.treinopersonalizado.core.bridge.OperationRequest
import com.treinopersonalizado.core.records.ChangeSet
import com.treinopersonalizado.core.records.DataCommand
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.Stats
import java.io.File
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** KT17: grava no Room o que a página gravaria e confere cada texto das Estatísticas com o dela (stats-view.test.ts). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 35], manifest = Config.NONE)
class StatsReaderTest {
    private val context: Context = RuntimeEnvironment.getApplication()

    private fun obj(vararg fields: Pair<String, Any?>) = JSONObject().also { o -> fields.forEach { (k, v) -> o.put(k, v ?: JSONObject.NULL) } }
    private fun <T> list(items: List<T>, write: (T) -> Any) = JSONArray(items.map(write))

    private fun view(now: Long, s: Stats) = obj(
        "now" to now, "blocks" to list(s.blocks) { obj("label" to it.label, "value" to it.value, "hint" to it.hint) },
        "heat" to obj("from" to s.heat.from, "weeks" to JSONArray(s.heat.weeks), "text" to s.heat.text, "said" to s.heat.said),
        "volume" to s.volume.let { v -> obj("now" to v.now, "before" to v.before, "change" to v.change, "up" to v.up, "weeks" to list(v.weeks) { obj("kg" to it.kg, "label" to it.label) }, "said" to v.said, "foot" to v.foot) },
        "series" to obj("intro" to s.series.intro, "rows" to list(s.series.rows) { obj("group" to it.group, "sets" to it.sets, "min" to it.min, "max" to it.max, "status" to it.status.text, "note" to it.note, "said" to it.said) }),
        "groups" to obj("rows" to list(s.groups.rows) { obj("group" to it.group, "sets" to it.sets, "said" to it.said) }, "untrained" to JSONArray(s.groups.untrained)),
        "recovery" to obj("intro" to s.recovery.intro, "rows" to list(s.recovery.rows) { obj("group" to it.group, "name" to it.name, "percent" to it.percent, "status" to it.status.wire, "note" to it.note, "said" to it.said) }),
        "balance" to list(s.balance) { obj("a" to it.a, "b" to it.b, "weaker" to it.weaker, "text" to it.text) },
    )

    @Test
    fun igualAoDaPagina() {
        val main = JSONObject(File("../../../app/src/storage/fixtures/stats-view.json").readText())
        val others = main.getJSONArray("others")
        for (example in listOf(main) + List(others.length(), others::getJSONObject)) check(example, TimeZone.getTimeZone(main.getString("timeZone")))
    }

    private fun check(example: JSONObject, zone: TimeZone) {
        val views = example.getJSONArray("views").let { a -> List(a.length()) { a.getJSONObject(it) } }
        val file = File(context.filesDir, "estatisticas.db")
        val db = TrainingDatabase.open(context, file.path)
        var got: Result<List<Stats>>? = null
        Thread {
            got = runCatching {
                val data = RoomDataRepository(db)
                data.execute(OperationRequest("data.apply", 1, "tentativa-1", data.draft().revision), DataCommand.Apply(ChangeSet.Inline(parseChanges(example.getJSONArray("records")))))
                views.map { StatsReader.read(data, example.getJSONObject("groups"), Moment(it.getLong("now"), zone)) }
            }
        }.apply { start(); join() }
        db.close(); file.delete()
        got!!.getOrThrow().forEachIndexed { i, s ->
            val mine = view(views[i].getLong("now"), s)
            for (key in views[i].keys()) assertEquals("$i $key", canonical(views[i].get(key)), canonical(mine.get(key)))
        }
    }
}
