package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Health
import com.treinopersonalizado.core.training.WeightGoal
import com.treinopersonalizado.core.training.Weekday

private typealias Rule = (Any?) -> Boolean

/** Os valores do app antigo que servem, e o que foi ignorado com o motivo. */
data class LegacyValues(val kept: Tree, val rejected: List<Pair<String, String>>)

data class LegacyReport(
    val plans: Int, val workouts: Int, val entries: Int,
    /** "3x10 · 40kg": séries iguais, sem as de verdade. */
    val aggregated: Int,
    val weighIns: Int, val checkins: Int,
    /** Sem data que sirva ou sem nenhuma série. */
    val skipped: Int,
    val rejected: List<Pair<String, String>>,
)

/** Os dados do app antigo (2.x), que guardava cada assunto como um texto JSON: legacy/validate.ts e legacy/migrate.ts. */
object Legacy {
    private const val DEPTH = 30

    // ---------- conferir ----------

    private val text: Rule = { it is String }
    private val bool: Rule = { it is Boolean }
    private val number: Rule = { it is Double && it.isFinite() }
    /** Os formulários antigos gravavam número como texto, às vezes com vírgula. */
    private val numeric: Rule = { number(it) || it == "" || it is String && numberOf(it) != null }
    private val day: Rule = { weekday(it) != null }
    private val written = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")
    private val dateText: Rule = { it is String && written.matches(it) }
    private fun list(rule: Rule): Rule = { it is List<*> && it.all(rule) }
    private fun map(rule: Rule): Rule = { tree(it)?.values?.all(rule) == true }
    /** Cada campo que vier tem de servir; faltar pode. */
    private fun fields(vararg rules: Pair<String, Rule>): Rule = { v -> tree(v)?.let { o -> rules.all { (k, rule) -> k !in o || rule(o[k]) } } == true }
    private fun each(names: String, rule: Rule) = names.split(" ").map { it to rule }.toTypedArray()
    private fun all(vararg rules: Rule): Rule = { v -> rules.all { it(v) } }
    private fun need(key: String, rule: Rule): Rule = { rule(tree(it)?.get(key)) }

    private val entry = fields(
        *each("name date type obs customName", text), *each("sets reps weight duration distance variantIndex", numeric), "done" to bool,
        "series" to list(fields("reps" to numeric, "weight" to numeric, "done" to bool)),
    )
    private val exercise = all(entry, need("id", text), need("name", text), fields(
        "optional" to bool, "alt" to text, *each("targetSets targetReps targetWeight targetDuration targetDistance restSeconds", numeric),
        "backups" to list(all(need("name", text), fields("type" to text))),
    ))
    private val workout = all(fields("focus" to text, "optional" to bool), need("name", text), need("exercises", list(exercise)))
    private val plan = all(
        fields(*each("id name description trainingTime createdAt updatedAt", text), "daysPerWeek" to numeric),
        { v -> tree(tree(v)?.get("schedule"))?.let { s -> Weekday.entries.all { workout(s[it.wire]) } } == true },
    )
    private val goal: Rule = { v ->
        val g = tree(v).orEmpty()
        fun kg(key: String) = number(g[key]) && g[key] as Double > 0
        kg("startWeight") && kg("targetWeight") && dateText(g["startedAt"]) &&
            ("checkpoints" !in g || tree(g["checkpoints"])?.all { (k, at) -> k in marks && dateText(at) && at as String >= g["startedAt"] as String } == true)
    }
    private val marks = setOf("25", "50", "75", "100")
    private val switches = "restAutoStart restSound restVibrate trainingReminders restBackgroundNotification restBackgroundHintShown"

    private val rules: Map<String, Rule> = mapOf(
        "treino_user_profile" to fields(
            *each("name birthdate sex activityLevel tmbFormula", text), *each("age height weight targetWeight bodyFatPercent", numeric), "weightGoal" to goal,
            "weightHistory" to list(all(need("date", text), need("weight", numeric), fields("imc" to numeric))),
        ),
        "treino_profiles" to map(plan), "treino_session_log" to map(list(entry)), "treino_exercise_history" to map(entry), "treino_water_log" to map(numeric),
        "treino_checkins" to map { day(it) || bool(it) }, "treino_daily_completion" to map(map(bool)), "treino_hints_seen" to map(bool),
        "treino_settings" to fields("restSeconds" to numeric, *each(switches, bool)), "treino_workout_meta" to map(fields("inicio" to text, "fim" to text, "minutos" to numeric)),
        "treino_workout_draft" to fields("date" to text, "profileId" to text, "workoutKey" to day, "formData" to map(entry)),
        "treino_gamification" to fields(
            "totalXP" to number, "longestStreak" to number, "bigWeightJump" to bool, "checkins" to map(fields("amount" to number, "full" to bool)),
            *each("waterBonus streakBonuses freeMealRewards birthdayGreeted nightCheckins equippedProfiles", map(bool)), "unlockedAchievements" to map(text),
        ),
    )
    /** Guardadas como texto simples. */
    private val plain = setOf("treino_active_profile_id", "treino_last_seen_version", "treino_last_backup_at", "treino_last_backup_nag", "treino_optional_migrated", "treino_log_sanitized")

    private fun safe(v: Any?, depth: Int = 0): Boolean = depth <= DEPTH && when (v) {
        is Map<*, *> -> v.all { (k, x) -> k !in BackupCheck.unsafe && safe(x, depth + 1) }
        is List<*> -> v.all { safe(it, depth + 1) }
        else -> true
    }

    /** Cada chave é avaliada sozinha: uma estragada não impede as outras de virem. */
    fun parse(raw: Tree): LegacyValues {
        val kept = LinkedHashMap<String, Any?>()
        val rejected = mutableListOf<Pair<String, String>>()
        for ((key, value) in raw) {
            val rule = rules[key]
            val why = when {
                rule == null && key !in plain -> "chave desconhecida"
                value !is String -> "valor não é texto"
                rule == null -> { kept[key] = value; null }
                else -> {
                    val parsed = runCatching { Json.parse(value) }
                    val found = tree(parsed.getOrNull() as? Map<*, *>)
                    when {
                        parsed.isFailure -> "JSON inválido"
                        found == null || !safe(found) -> "estrutura inválida"
                        !rule(found) -> "formato não reconhecido"
                        else -> { kept[key] = found; null }
                    }
                }
            }
            if (why != null) rejected += key to why
        }
        return LegacyValues(kept, rejected)
    }

    // ---------- converter ----------

    private fun str(v: Any?) = v as? String ?: ""
    private fun obj(v: Any?): Tree = tree(v as? Map<*, *>).orEmpty()
    private fun items(v: Any?): List<Any?> = v as? List<*> ?: emptyList<Any?>()
    private fun num(v: Any?): Double? = when (v) { is Double -> v.takeIf { it.isFinite() }; is String -> numberOf(v); else -> null }
    private fun positive(v: Any?) = num(v)?.takeIf { it > 0 }
    private fun date(v: Any?): String? = (v as? String)?.takeIf { written.matches(it) && it >= "1000" && Dates.exists(it) }
    private fun flags(v: Any?): Tree = obj(v).filterValues { it == true }
    private fun mode(type: Any?) = if (type == "cardio") "cardio" else "reps"
    private fun whole(n: Double) = Math.floor(n + 0.5)

    fun migrate(values: LegacyValues, today: String, now: String): Pair<Tree, LegacyReport> {
        val v = values.kept
        val plans = obj(v["treino_profiles"]).mapValues { (id, p) -> plan(id, obj(p), today) }
        val active = str(v["treino_active_profile_id"])
        val checkins = obj(v["treino_checkins"]).filter { (d, x) -> date(d) != null && x != false }.mapValues { (_, x) -> mapOf("dayKey" to weekday(x)?.wire) }
        val history = History(v, plans, checkins)
        val workouts = history.workouts()
        val profile = profile(obj(v["treino_user_profile"]))
        val data = mapOf(
            "schemaVersion" to BackupCheck.SCHEMA.toDouble(), "profile" to profile, "plans" to plans, "activePlanId" to if (active in plans) active else plans.keys.firstOrNull(), "workouts" to workouts, "checkins" to checkins,
            "water" to obj(v["treino_water_log"]).filterKeys { date(it) != null }.mapValues { positive(it.value) }.filterValues { it != null },
            "gamification" to game(obj(v["treino_gamification"])), "settings" to settings(obj(v["treino_settings"])), "sync" to mapOf("changed" to emptyMap<String, Any?>(), "deleted" to emptyMap()),
            "meta" to mapOf("hintsSeen" to flags(v["treino_hints_seen"])) + treeOf("lastBackupAt" to str(v["treino_last_backup_at"]).ifEmpty { null }, "lastSeenVersion" to str(v["treino_last_seen_version"]).ifEmpty { null }),
        )
        return Sync.stampAll(data, now) to
            LegacyReport(plans.size, workouts.size, workouts.sumOf { items(it["entries"]).size }, history.aggregated, items(profile["weighIns"]).size, checkins.size, history.skipped, values.rejected)
    }

    private fun profile(p: Tree): Tree {
        fun oneOf(key: String, default: String, vararg options: String) = if (p[key] in options) p[key] else default
        // uma pesagem por dia: a última gravada vence
        val weighIns = items(p["weightHistory"]).map(::obj).mapNotNull { r -> date(r["date"])?.let { d -> positive(r["weight"])?.let { d to it } } }.toMap().toSortedMap()
        val target = positive(p["targetWeight"])
        val first = weighIns.entries.firstOrNull()
        var goal = tree(p["weightGoal"] as? Map<*, *>)?.let { g ->
            goal(g["startWeight"] as Double, g["targetWeight"] as Double, str(g["startedAt"]), obj(g["checkpoints"]).filterValues { date(it) != null })
        }
        // sem ponto de partida gravado, ou com o de outro alvo: a meta vale desde a primeira pesagem, com os marcos refeitos
        if (target != null && first != null && goal?.get("targetWeight") != target) {
            val marks = LinkedHashMap<String, Any?>()
            for ((d, kg) in weighIns) Health.goalProgress(WeightGoal(first.value, target), kg)?.marks?.filter { it.reached }?.forEach { m -> if (m.percent.toString() !in marks) marks[m.percent.toString()] = d }
            goal = goal(first.value, target, first.key, marks)
        }
        return mapOf(
            "name" to str(p["name"]), "birthdate" to str(p["birthdate"]), "sex" to oneOf("sex", "", "masculino", "feminino"), "activityLevel" to oneOf("activityLevel", "moderado", "sedentario", "intenso"),
            "tmbFormula" to oneOf("tmbFormula", "mifflin", "harris", "katch"), "heightCm" to positive(p["height"]), "weightKg" to positive(p["weight"]), "targetWeightKg" to target,
            "bodyFatPercent" to positive(p["bodyFatPercent"])?.takeIf { it < 100 }, "weighIns" to weighIns.map { (d, kg) -> mapOf("date" to d, "weight" to kg) },
        ) + treeOf("weightGoal" to goal)
    }

    private fun goal(start: Double, target: Double, since: String, marks: Tree) = treeOf("startWeight" to start, "targetWeight" to target, "startedAt" to since, "checkpoints" to marks.ifEmpty { null })

    private fun plan(id: String, p: Tree, today: String): Tree = mapOf(
        "id" to id, "name" to str(p["name"]).ifEmpty { "Plano sem nome" }, "description" to str(p["description"]), "trainingTime" to str(p["trainingTime"]),
        "createdAt" to (date(p["createdAt"]) ?: today), "updatedAt" to (date(p["updatedAt"]) ?: today),
        "days" to Weekday.entries.associate { k ->
            val d = obj(obj(p["schedule"])[k.wire])
            k.wire to mapOf("name" to str(d["name"]), "focus" to str(d["focus"]), "optional" to (d["optional"] == true), "exercises" to items(d["exercises"]).map { exercise(obj(it)) })
        },
    )

    private fun exercise(e: Tree): Tree {
        val mode = mode(e["type"])
        return mapOf(
            "id" to str(e["id"]), "name" to str(e["name"]).clean().ifEmpty { "Exercício sem nome" }, "mode" to mode, "sets" to (positive(e["targetSets"]) ?: if (mode == "cardio") 1.0 else 3.0),
            "reps" to (positive(e["targetReps"]) ?: 10.0), "weight" to (num(e["targetWeight"]) ?: 0.0), "minutes" to (positive(e["targetDuration"]) ?: 20.0), "km" to (num(e["targetDistance"]) ?: 0.0),
            "optional" to (e["optional"] == true),
            "alternatives" to items(e["backups"]).map(::obj).filter { str(it["name"]).clean().isNotEmpty() }.map { mapOf("name" to str(it["name"]).clean(), "mode" to mode(it["type"])) },
        ) + treeOf("tip" to str(e["alt"]).clean().take(500).ifEmpty { null }, "restSeconds" to positive(e["restSeconds"]))
    }

    /** Os registros por exercício do app antigo viram um treino por dia. */
    private class History(private val v: Tree, private val plans: Map<String, Tree>, private val checkins: Map<String, Tree>) {
        var skipped = 0
        var aggregated = 0

        private class Place(val plan: Tree, val day: String, val index: Int, val name: String)
        private class Item(val order: Int, val entry: Tree, val place: Place?)

        private fun checkinDay(date: String) = checkins[date]?.get("dayKey") as String?

        /** Onde o exercício está nos planos; prefere o dia da presença. */
        private fun locate(id: String, prefer: String?): Place? {
            val found = plans.values.asSequence().flatMap { p ->
                Weekday.entries.asSequence().mapNotNull { k ->
                    val list = items(obj(obj(p["days"])[k.wire])["exercises"]).map(::obj)
                    list.indexOfFirst { it["id"] == id }.takeIf { it >= 0 }?.let { Place(p, k.wire, it, str(list[it]["name"])) }
                }
            }.toList()
            return found.firstOrNull { it.day == prefer } ?: found.firstOrNull()
        }

        /** O diário vence o "último registro" do mesmo exercício e dia. */
        private fun records(): List<Pair<String, Tree>> {
            val log = obj(v["treino_session_log"]).flatMap { (key, list) -> items(list).map { key to obj(it) } }
            return (log + obj(v["treino_exercise_history"]).map { (key, e) -> key to obj(e) }).distinctBy { (key, e) -> "$key|${str(e["date"])}" }
        }

        private fun sets(e: Tree): List<Tree> {
            fun set(reps: Any?, weight: Any?) = mapOf("reps" to whole(num(reps) ?: 0.0), "weight" to (num(weight) ?: 0.0).coerceAtLeast(0.0), "kind" to "work")
            val series = items(e["series"])
            if (series.isNotEmpty()) return series.map(::obj).map { set(it["reps"], it["weight"]) }.filter { it["reps"] as Double > 0 }
            val one = set(e["reps"], e["weight"])
            return if (one["reps"] as Double > 0) List((num(e["sets"]) ?: 0.0).toInt().coerceAtLeast(0)) { one } else emptyList()
        }

        private fun entry(key: String, e: Tree, place: Place?): Tree? {
            val name = str(e["name"]).clean().ifEmpty { place?.name ?: key }
            val base = mapOf("key" to ExerciseName.key(name), "name" to name, "mode" to mode(e["type"]))
            val note = treeOf("note" to str(e["obs"]).clean().ifEmpty { null })
            if (e["type"] == "cardio") {
                val minutes = positive(e["duration"]) ?: return null
                return base + mapOf("sets" to emptyList<Any>(), "cardio" to treeOf("minutes" to minutes, "km" to positive(e["distance"]))) + note
            }
            val sets = sets(e).ifEmpty { return null }
            val summed = items(e["series"]).isEmpty()
            if (summed) aggregated++
            return base + ("sets" to sets) + treeOf("aggregated" to true.takeIf { summed }) + note
        }

        fun workouts(): List<Tree> {
            val byDate = sortedMapOf<String, MutableList<Item>>()
            var sequence = 0
            for ((key, e) in records()) {
                val date = date(e["date"])
                val id = if (key.startsWith("custom__")) "" else key.substringBefore("__v")
                val place = if (date == null || id.isEmpty()) null else locate(id, checkinDay(date))
                val entry = if (date == null) null else entry(key, e, place)
                if (entry == null) { skipped++; continue }
                byDate.getOrPut(date!!) { mutableListOf() } += Item(place?.index ?: (1000 + sequence), entry, place)
                sequence++
            }
            return byDate.map { (date, list) -> workout(date, list.sortedBy { it.order }) }
        }

        private fun workout(date: String, list: List<Item>): Tree {
            val here = checkinDay(date)
            val places = list.mapNotNull { it.place }
            val origin = places.firstOrNull { here == null || it.day == here } ?: places.firstOrNull()
            val day = here ?: origin?.day
            val meta = obj(obj(v["treino_workout_meta"])[date])
            return treeOf(
                "id" to "m-$date", "date" to date, "source" to "migrated", "entries" to list.map { it.entry }, "dayKey" to day, "planId" to origin?.plan?.get("id"),
                "dayName" to origin?.let { str(obj(obj(it.plan["days"])[day])["name"]).ifEmpty { null } }, "durationMin" to positive(meta["minutos"])?.let(::whole),
                "startedAt" to str(meta["inicio"]).ifEmpty { null }, "endedAt" to str(meta["fim"]).ifEmpty { null },
            )
        }
    }

    private fun settings(s: Tree): Tree = mapOf(
        "restSeconds" to 90.0, "restAutoStart" to true, "restSound" to true, "restVibrate" to true, "trainingReminders" to false, "restBackgroundNotification" to false, "restBackgroundHintShown" to false,
    ) + treeOf("restSeconds" to positive(s["restSeconds"])?.let(::whole)) + s.filter { (k, x) -> k in switches.split(" ") && x is Boolean }

    private fun game(g: Tree): Tree {
        fun least(key: String) = (num(g[key]) ?: 0.0).coerceAtLeast(0.0)
        // o app antigo não guardava o XP de cada bônus: ficam com 0, e o valor deles vai para a base
        fun none(key: String) = flags(g[key]).mapValues { 0.0 }
        val out = mapOf(
            "baseXP" to 0.0, "longestStreak" to least("longestStreak"), "bigWeightJump" to (g["bigWeightJump"] == true),
            "checkinXP" to obj(g["checkins"]).filter { (d, r) -> date(d) != null && num(obj(r)["amount"]) != null }.mapValues { (_, r) -> mapOf("amount" to num(obj(r)["amount"]), "full" to (obj(r)["full"] == true)) },
            "waterBonus" to none("waterBonus"), "streakBonuses" to none("streakBonuses"), "freeMealRewards" to flags(g["freeMealRewards"]), "birthdayGreeted" to flags(g["birthdayGreeted"]),
            "nightCheckins" to flags(g["nightCheckins"]), "activatedPlans" to flags(g["equippedProfiles"]), "achievements" to obj(g["unlockedAchievements"]).filterValues { it is String },
        )
        val full = out + ("baseXP" to (least("totalXP") - Sync.totalXp(out)).coerceAtLeast(0.0))
        return full + ("totalXP" to Sync.totalXp(full))
    }
}
