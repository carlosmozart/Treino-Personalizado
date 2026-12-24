package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.DataContract
import com.treinopersonalizado.core.records.Place
import com.treinopersonalizado.core.records.RecordChange
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener

/** Um valor JSON qualquer (objeto, número, texto) como texto, e de volta. */
internal fun jsonText(value: Any?): String = JSONArray().put(value ?: JSONObject.NULL).toString().let { it.substring(1, it.length - 1) }
internal fun jsonValue(text: String): Any = JSONTokener(text).nextValue()

/** Tira de um objeto o que tem coluna. O que sobra, por ser desconhecido ou de outro tipo, vai para `extra`. */
internal class Rest(source: JSONObject) {
    private val json = JSONObject().also { for (k in source.keys()) it.put(k, source.get(k)) }

    fun text(key: String): String? = (json.opt(key) as? String)?.also { json.remove(key) }
    fun flag(key: String): Boolean? = (json.opt(key) as? Boolean)?.also { json.remove(key) }
    fun whole(key: String): Long? = when (val v = json.opt(key)) { is Int, is Long -> (v as Number).toLong().also { json.remove(key) } else -> null }
    fun number(key: String): Double? = (json.opt(key) as? Number)?.toDouble()?.also { json.remove(key) }

    /** Quilos em gramas inteiras. Se não couber exato, a coluna fica aproximada e o número original fica em `extra`. */
    fun grams(key: String): Long? {
        val kg = (json.opt(key) as? Number)?.toDouble() ?: return null
        val grams = Math.round(kg * 1000)
        if (grams / 1000.0 == kg) json.remove(key)
        return grams
    }

    /** A lista de objetos do campo; null (e o campo fica em `extra`) se está vazia ou não é bem isso. */
    fun objects(key: String): List<JSONObject>? {
        val list = (json.opt(key) as? JSONArray)?.let { a -> (0 until a.length()).map { a.opt(it) as? JSONObject ?: return null } }
        return list?.takeIf { it.isNotEmpty() }?.also { json.remove(key) }
    }

    fun remove(key: String) { json.remove(key) }
    fun extra(): String? = if (json.length() == 0) null else json.toString()
}

/** O objeto de volta: as colunas por cima do `extra`, que vence quando tem o mesmo campo. */
internal class Whole(extra: String?) {
    val json = if (extra == null) JSONObject() else JSONObject(extra)

    fun put(key: String, value: Any?): Whole {
        if (value != null && !json.has(key)) json.put(key, if (value is Double) plain(value) else value)
        return this
    }

    fun grams(key: String, grams: Long?): Whole = put(key, grams?.let { it / 1000.0 })

    companion object {
        /** 20.0 sai como 20, igual ao JavaScript. */
        private fun plain(value: Double): Any = if (value % 1.0 == 0.0 && Math.abs(value) < 9e15) value.toLong() else value
    }
}

internal fun JSONObject.need(key: String): String = opt(key) as? String ?: throw BadInput("falta o texto \"$key\"")
internal fun JSONObject.needObjects(key: String): List<JSONObject> {
    val list = opt(key) as? JSONArray ?: throw BadInput("falta a lista \"$key\"")
    return (0 until list.length()).map { list.opt(it) as? JSONObject ?: throw BadInput("item fora do formato em \"$key\"") }
}

private val CATEGORIES = DataContract.CATEGORIES.toSet()

/** As mudanças como vêm da página (`RecordChange`, em records.ts). */
internal fun parseChanges(list: JSONArray): List<RecordChange> {
    if (list.length() > DataContract.MAX_CHANGES) throw BadInput("mudanças demais numa parte: ${list.length()}")
    return (0 until list.length()).map { i ->
        val o = list.opt(i) as? JSONObject ?: throw BadInput("mudança fora do formato")
        val category = o.need("c")
        if (category !in CATEGORIES) throw BadInput("categoria desconhecida")
        val id = o.need("id")
        if (o.optBoolean("del")) return@map RecordChange.Delete(category, id)
        val place = when {
            !o.has("after") -> Place.Keep
            o.isNull("after") -> Place.First
            else -> Place.After(o.need("after"))
        }
        if (!o.has("v") && place == Place.Keep) throw BadInput("mudança vazia")
        RecordChange.Put(category, id, if (o.has("v")) jsonText(o.get("v")) else null, place)
    }
}

internal fun parseChanges(text: String): List<RecordChange> =
    try { parseChanges(JSONArray(text)) } catch (e: JSONException) { throw BadInput("mudanças ilegíveis") }
