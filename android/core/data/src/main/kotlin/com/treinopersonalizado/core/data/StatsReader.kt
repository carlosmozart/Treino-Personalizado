package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.DataContract
import com.treinopersonalizado.core.records.DataRepository
import com.treinopersonalizado.core.records.WORKOUTS
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.Rewards
import com.treinopersonalizado.core.training.Stats
import org.json.JSONArray
import org.json.JSONObject

/**
 * KT17: as Estatísticas lidas do banco. Só lê; chamar na linha do banco. `groups` traz o grupo muscular de cada
 * exercício do histórico: a biblioteca ainda mora só na página, que o manda ao abrir a tela.
 */
object StatsReader {
    fun read(data: DataRepository, groups: JSONObject, now: Moment): Stats {
        val (query, rewards) = EngineCompare.read(ask(joined(data), groups))
        return Stats(query, now, Rewards.streak(rewards, now.today), rewards.game.longestStreak)
    }

    /** Os registros juntos de novo, como joinRecords (records.ts). Protocolo e o que a tela não usa ficam de fora. */
    private fun joined(data: DataRepository): JSONObject {
        val documents = mutableMapOf<String, JSONObject>()
        val rest = mutableListOf<Triple<String, String, JSONObject>>()
        var cursor: String? = null
        do {
            val page = data.page(cursor, DataContract.MAX_PAGE)
            for (r in page.records) when (r.category) {
                "root", "profile", "gamification", "settings", "rpg" -> documents[r.category] = JSONObject(r.json)
                // o valor pode ser um número ou um texto solto
                in MAPS, in LISTS -> rest += Triple(r.category, r.id, JSONObject("{\"v\":${r.json}}"))
            }
            cursor = page.next
        } while (cursor != null)
        val root = documents.remove("root") ?: JSONObject()
        for ((category, id, value) in rest) {
            val holder = if ('.' in category) documents[category.substringBefore('.')] ?: continue else root
            val field = category.substringAfter('.')
            if (category in LISTS) (holder.optJSONArray(field) ?: JSONArray().also { holder.put(field, it) }).put(value.get("v"))
            else (holder.optJSONObject(field) ?: JSONObject().also { holder.put(field, it) }).put(id, value.get("v"))
        }
        for ((name, document) in documents) root.put(name, document)
        return root
    }

    /** O mesmo que engineAsk monta em `data` (engine-compare.ts). */
    private fun ask(app: JSONObject, groups: JSONObject): JSONObject {
        val profile = app.optJSONObject("profile") ?: JSONObject()
        val settings = app.optJSONObject("settings") ?: JSONObject()
        val goal = profile.optJSONObject("weightGoal")
        if (settings.isNull("loadSource")) settings.put("loadSource", if (settings.optBoolean("autoProgression", true)) "auto" else "last")
        val rewards = JSONObject().put("gamification", app.getJSONObject("gamification")).put("checkpoints", goal?.optJSONObject("checkpoints") ?: JSONObject())
        for (key in listOf("checkins", "moves", "extraDays", "water", "rpg", "dayNotes")) app.optJSONObject(key)?.let { rewards.put(key, it) }
        for (key in listOf("birthdate", "activityLevel", "waterGoalMl")) if (!profile.isNull(key)) rewards.put(key, profile.get(key))
        rewards.put("activities", values(app.optJSONObject("activities")))
        val out = JSONObject().put("settings", settings).put("groups", groups).put("rewards", rewards).put("plans", values(app.optJSONObject("plans")))
            .put("workouts", app.optJSONArray(WORKOUTS) ?: JSONArray()).put("weighIns", profile.optJSONArray("weighIns") ?: JSONArray())
            .put("checkins", JSONArray(app.optJSONObject("checkins")?.keys()?.asSequence()?.toList().orEmpty()))
        for (key in listOf("weightKg", "sex")) if (!profile.isNull(key)) out.put(key, profile.get(key))
        goal?.let { out.put("weightGoal", it) }
        app.text("activePlanId")?.let { out.put("activePlanId", it) }
        return out
    }

    private fun values(o: JSONObject?) = JSONArray(o?.keys()?.asSequence()?.map(o::get)?.toList().orEmpty())

    private val LISTS = setOf(WORKOUTS, "profile.weighIns")
    private val MAPS = setOf(
        "plans", "checkins", "water", "dayNotes", "activities", "moves", "extraDays", "gamification.checkinXP", "gamification.waterBonus", "gamification.streakBonuses", "gamification.challengeBonus",
        "gamification.freeMealRewards", "gamification.achievements", "gamification.birthdayGreeted", "gamification.nightCheckins", "gamification.activatedPlans",
    )
}
