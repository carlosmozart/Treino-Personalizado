package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.DataContract
import com.treinopersonalizado.core.records.DataRecord
import com.treinopersonalizado.core.records.DataRepository
import com.treinopersonalizado.core.records.WORKOUTS
import com.treinopersonalizado.core.training.History
import com.treinopersonalizado.core.training.LoggedActivity
import org.json.JSONObject

/** KT17: o Histórico lido do banco. Setas e recordes olham todos os treinos, então vêm todos. Só lê; chamar na linha do banco. */
object HistoryReader {
    fun read(data: DataRepository): History {
        val found = mutableMapOf<String, MutableList<DataRecord>>()
        var cursor: String? = null
        do {
            val page = data.page(cursor, DataContract.MAX_PAGE)
            for (r in page.records) if (r.category in WANTED) found.getOrPut(r.category) { mutableListOf() } += r
            cursor = page.next
        } while (cursor != null)
        fun all(category: String) = found[category].orEmpty().map { JSONObject(it.json) }
        val settings = all("settings").singleOrNull() ?: JSONObject()
        return History(
            all(WORKOUTS).map(TrainingJson::workout),
            all("activities").map { LoggedActivity(it.getString("id"), it.getString("date"), it.getString("kind"), it.getInt("minutes"), it.text("note")) },
            TrainingJson.volume(settings, all("profile.weighIns").map(TrainingJson::weighIn), all("profile").singleOrNull()?.number("weightKg")),
            settings.optBoolean("compareSets", true), TrainingJson.weekStart(settings),
        )
    }

    private val WANTED = setOf("settings", "profile", "profile.weighIns", "activities", WORKOUTS)
}
