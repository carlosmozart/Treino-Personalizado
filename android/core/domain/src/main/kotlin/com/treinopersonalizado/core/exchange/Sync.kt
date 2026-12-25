package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName

/** Quantos registros de cada tipo. */
data class RecordCount(val workouts: Int, val plans: Int, val others: Int)

/** O que muda ao restaurar: `adds` e `updates` ao juntar, `loses` ao substituir. */
data class RestorePreview(val workouts: Int, val plans: Int, val from: String?, val to: String?, val adds: RecordCount, val updates: Int, val loses: RecordCount)

/**
 * Duas cópias dos dados (aparelho e backup) viram uma: cada registro tem o seu carimbo, e vence a mudança ou
 * a exclusão mais nova. Trabalha com o formato gravado, sem perder campo que este código não conhece.
 */
object Sync {
    // a parte dos dados e o começo da chave de sincronização
    private val always = listOf("plans" to "plan", "checkins" to "checkin", "water" to "water")
    private val optional = listOf(
        "dayNotes" to "daynote", "measurements" to "measure", "moves" to "move", "extraDays" to "extra", "activities" to "activity", "protocols" to "protocol", "doses" to "dose", "healthLog" to "health",
    )
    private const val PROFILE = "profile"
    private const val SETTINGS = "settings"
    private const val ACTIVE = "activePlan"
    private const val RPG = "rpg"

    private fun Tree.part(key: String): Tree = tree(this[key]).orEmpty()
    private fun Tree.items(key: String): List<Tree> = (this[key] as? List<*>).orEmpty().mapNotNull(::tree)
    private fun List<Tree>.by(field: String): Tree = Json.ordered(associateBy { it[field] as String })
    private fun number(v: Any?) = v as? Double ?: 0.0

    private fun favorites(settings: Tree): Tree = Json.ordered((settings["favorites"] as? List<*>).orEmpty().associateBy { it as String })
    private fun custom(settings: Tree): Tree = Json.ordered(settings.items("customExercises").associateBy { ExerciseName.key(it["name"] as String) })

    /** Os registros que têm carimbo próprio, pelo começo da chave. */
    private fun records(d: Tree): Map<String, Tree> = linkedMapOf("workout" to d.items("workouts").by("id")) + always.take(1).associate { (part, prefix) -> prefix to d.part(part) } +
        mapOf("weighin" to d.part(PROFILE).items("weighIns").by("date")) + (always.drop(1) + optional).associate { (part, prefix) -> prefix to d.part(part) }

    private fun library(settings: Tree) = mapOf("favorite" to favorites(settings), "custom" to custom(settings), "alias" to settings.part("aliases"))

    // ---------- carimbos ----------

    /** Carimba o que ainda não tem carimbo. */
    fun stampAll(d: Tree, now: String): Tree {
        val keys = (records(d) + library(d.part(SETTINGS))).flatMap { (prefix, all) -> all.keys.map { "$prefix:$it" } } + listOf(PROFILE, SETTINGS, ACTIVE) + listOfNotNull(RPG.takeIf { d[RPG] != null })
        val sync = d.part("sync")
        return d + ("sync" to mapOf("changed" to keys.associateWith { now } + sync.part("changed"), "deleted" to sync.part("deleted")))
    }

    fun totalXp(g: Tree): Double = number(g["baseXP"]) + g.part("checkinXP").values.sumOf { number(tree(it)!!["amount"]) } +
        listOf("waterBonus", "streakBonuses", "challengeBonus").sumOf { k -> g.part(k).values.sumOf(::number) }

    /** Completa dados de antes dos carimbos e do XP por registro. */
    fun normalize(d: Tree, now: String): Tree {
        val g = d.part("gamification")
        val bonuses = listOf("waterBonus", "streakBonuses")
        var out = d
        if (g["baseXP"] !is Double || bonuses.any { k -> g.part(k).values.any { it !is Double } }) {
            val clean = g + bonuses.associateWith { k -> g.part(k).mapValues { number(it.value) } } + ("baseXP" to 0.0)
            val full = clean + ("baseXP" to (number(g["totalXP"]) - totalXp(clean)).coerceAtLeast(0.0))
            out = out + ("gamification" to full + ("totalXP" to totalXp(full)))
        }
        return if (out["sync"] == null) stampAll(out, now) else out
    }

    // ---------- junção ----------

    private class Stamps(val local: Tree, val remote: Tree, val deleted: MutableMap<String, String>) {
        fun of(side: Tree, key: String) = side[key] as String? ?: ""
        /** Empate fica com o aparelho. */
        fun local(key: String) = of(local, key) >= of(remote, key)

        fun merge(prefix: String, a: Tree, b: Tree): Tree = Json.ordered(buildMap {
            for (id in a.keys + b.keys) {
                val key = "$prefix:$id"
                val gone = deleted[key]
                if (!gone.isNullOrEmpty() && gone >= maxOf(of(local, key), of(remote, key))) continue
                put(id, if (id in a && (id !in b || local(key))) a[id] else b[id])
            }
        })
    }

    fun merge(local: Tree, remote: Tree): Tree {
        val (here, there) = local.part("sync") to remote.part("sync")
        fun newest(a: Tree, b: Tree) = LinkedHashMap<String, String>().also { out ->
            for ((k, at) in b) out[k] = at as String
            for ((k, at) in a) if (at as String >= out[k].orEmpty()) out[k] = at
        }
        val deleted = newest(here.part("deleted"), there.part("deleted"))
        val stamps = Stamps(here.part("changed"), there.part("changed"), deleted)
        val (a, b) = records(local) to records(remote)
        val merged = a.keys.associateWith { stamps.merge(it, a.getValue(it), b.getValue(it)) }
        val plans = merged.getValue("plan")
        val weighIns = merged.getValue("weighin").values.map { tree(it)!! }.sortedBy { it["date"] as String }

        val settings = (if (stamps.local(SETTINGS)) local else remote).part(SETTINGS) - setOf("favorites", "customExercises", "aliases")
        // os ajustes vêm inteiros do lado mais novo, mas a biblioteca pessoal junta item a item
        val (mine, theirs) = library(local.part(SETTINGS)) to library(remote.part(SETTINGS))
        val library = mine.keys.associateWith { stamps.merge(it, mine.getValue(it), theirs.getValue(it)) }

        var active = (if (stamps.local(ACTIVE)) local else remote)["activePlanId"] as String?
        if (!active.isNullOrEmpty() && active !in plans) active = plans.keys.firstOrNull()
        val rpg = if (local[RPG] == null) remote[RPG] else if (remote[RPG] == null || stamps.local(RPG)) local[RPG] else remote[RPG]

        val changed = newest(here.part("changed"), there.part("changed"))
        for ((k, at) in deleted.toMap()) if (at >= changed[k].orEmpty()) changed.remove(k) else deleted.remove(k)

        return mapOf(
            "schemaVersion" to local["schemaVersion"],
            PROFILE to (if (stamps.local(PROFILE)) local else remote).part(PROFILE) + ("weighIns" to weighIns) + (weighIns.lastOrNull()?.let { mapOf("weightKg" to it["weight"]) }.orEmpty()),
            "activePlanId" to active,
            "workouts" to merged.getValue("workout").values.map { tree(it)!! }.sortedWith(compareBy({ it["date"] as String }, { it["startedAt"] as String? ?: "" })),
            "gamification" to game(local.part("gamification"), remote.part("gamification"), merged.getValue("checkin").keys),
            SETTINGS to settings + treeOf(
                "favorites" to library.getValue("favorite").keys.toList().ifEmpty { null }, "customExercises" to library.getValue("custom").values.toList().ifEmpty { null },
                "aliases" to library.getValue("alias").ifEmpty { null },
            ),
            "sync" to mapOf("changed" to changed, "deleted" to deleted),
            "meta" to local.part("meta") + ("hintsSeen" to remote.part("meta").part("hintsSeen") + local.part("meta").part("hintsSeen")),
        ) + always.associate { (part, prefix) -> part to merged.getValue(prefix) } + treeOf(*optional.map { (part, prefix) -> part to merged.getValue(prefix).ifEmpty { null } }.toTypedArray(), RPG to rpg)
    }

    /** O que foi conquistado em qualquer uma das cópias fica. */
    private fun game(a: Tree, b: Tree, checkins: Set<String>): Tree {
        fun union(key: String, second: (Any?, Any?) -> Boolean = { _, _ -> false }): Tree = buildMap {
            putAll(a.part(key))
            for ((k, v) in b.part(key)) if (k !in this || second(get(k), v)) put(k, v)
        }
        val greater = { p: Any?, q: Any? -> number(q) > number(p) }
        fun max(key: String) = maxOf(number(a[key]), number(b[key]))
        val out = mapOf(
            "baseXP" to max("baseXP"), "longestStreak" to max("longestStreak"),
            // XP de check-in só vale para dias que continuam com check-in
            "checkinXP" to union("checkinXP") { p, q -> number(tree(q)!!["amount"]) > number(tree(p)!!["amount"]) }.filterKeys { it in checkins },
            "waterBonus" to union("waterBonus", greater), "streakBonuses" to union("streakBonuses", greater),
            "freeMealRewards" to union("freeMealRewards"), "achievements" to union("achievements") { p, q -> (q as String) < (p as String) }, "birthdayGreeted" to union("birthdayGreeted"),
            "nightCheckins" to union("nightCheckins"), "activatedPlans" to union("activatedPlans"),
        ) + treeOf(
            "challengeBonus" to if (a["challengeBonus"] == null && b["challengeBonus"] == null) null else union("challengeBonus", greater),
            "bigWeightJump" to if (a["bigWeightJump"] == true) true else b["bigWeightJump"],
        )
        return out + ("totalXP" to totalXp(out))
    }

    // ---------- prévia ----------

    /** O que entra ao juntar e o que some ao substituir, contado com a mesma junção que vai valer. */
    fun preview(current: Tree, file: Tree): RestorePreview {
        fun all(d: Tree) = records(d).flatMap { (prefix, records) -> records.map { (id, v) -> "$prefix:$id" to Json.write(if (prefix == "weighin") tree(v)!!["weight"] else v) } }.toMap()
        fun count(from: Map<String, String>, without: Map<String, String>) = (from.keys - without.keys).let { keys ->
            val workouts = keys.count { it.startsWith("workout:") }
            val plans = keys.count { it.startsWith("plan:") }
            RecordCount(workouts, plans, keys.size - workouts - plans)
        }
        val (here, there, merged) = Triple(all(current), all(file), all(merge(current, file)))
        val dates = file.items("workouts").map { it["date"] as String }.sorted()
        return RestorePreview(dates.size, file.part("plans").size, dates.firstOrNull(), dates.lastOrNull(), count(merged, here), merged.count { (k, v) -> k in here && here[k] != v }, count(here, there))
    }
}
