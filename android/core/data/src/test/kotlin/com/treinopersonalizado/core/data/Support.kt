package com.treinopersonalizado.core.data

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

internal val context: Context get() = ApplicationProvider.getApplicationContext()

internal fun openTest(name: String): TrainingDatabase = TrainingDatabase.builder(context, name).allowMainThreadQueries().build()

/** Uma sequência gravada pelos testes do TypeScript. */
internal fun sequence(name: String) = JSONArray(File(System.getProperty("room.fixtures")!!, name).readText())

/** O mesmo texto para o mesmo valor: sem a ordem das chaves e com 20 igual a 20.0. */
internal fun canonical(value: Any?): String = when (value) {
    is JSONObject -> value.keys().asSequence().sorted().joinToString(",", "{", "}") { "$it:${canonical(value.get(it))}" }
    is JSONArray -> (0 until value.length()).joinToString(",", "[", "]") { canonical(value.get(it)) }
    is Number -> value.toDouble().toString()
    is String -> JSONObject.quote(value)
    else -> value.toString()
}

internal fun apply(attemptId: String, revision: Long, vararg changes: JSONObject, name: String = "data.apply", input: JSONObject = JSONObject()): JSONObject =
    JSONObject().put("name", name).put("version", 1).put("attemptId", attemptId).put("expectedRevision", revision).put("input", input.put("changes", JSONArray(changes.toList())))

internal fun put(category: String, id: String, value: Any): JSONObject = JSONObject().put("c", category).put("id", id).put("v", value)

internal fun workout(id: String, date: String, name: String = "Supino", sets: Int = 3, weight: Double = 40.0): JSONObject = JSONObject().put("id", id).put("date", date).put("source", "app").put(
    "entries", JSONArray().put(
        JSONObject().put("key", name.lowercase()).put("name", name).put("mode", "reps")
            .put("sets", JSONArray((0 until sets).map { JSONObject().put("reps", 8).put("weight", weight + it).put("kind", "work") }))
    )
)

internal fun allPages(gateway: DataGateway): String {
    val out = JSONArray()
    var cursor: Any = JSONObject.NULL
    do {
        val page = gateway.call("page", JSONObject().put("cursor", cursor).put("limit", 200)) as JSONObject
        val records = page.getJSONArray("records")
        for (i in 0 until records.length()) out.put(records.get(i))
        cursor = page.get("next")
    } while (cursor != JSONObject.NULL)
    return canonical(out)
}
