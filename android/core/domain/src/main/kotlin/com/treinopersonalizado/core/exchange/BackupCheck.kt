package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Weekday

private typealias Check = (Any?) -> Boolean

/**
 * O que entra no app precisa abrir em todas as telas. Diz onde está o primeiro defeito, em português, ou
 * nulo. Campo que versões antigas não tinham pode faltar; o que existe com o tipo errado é recusado,
 * nunca adivinhado. As mesmas regras, na mesma ordem, de backup-validate.ts.
 */
object BackupCheck {
    const val SCHEMA = 1
    private const val DEPTH = 30
    /** Chaves que quebrariam a página, que lê o mesmo arquivo. */
    internal val unsafe = setOf("__proto__", "constructor", "prototype")

    private val str: Check = { it is String }
    private val bool: Check = { it is Boolean }
    private val num: Check = { it is Double && Math.abs(it) <= 1e9 }
    private val array: Check = { it is List<*> }
    private val obj: Check = { it is Map<*, *> }
    private fun within(min: Double, max: Double): Check = { num(it) && (it as Double) in min..max }
    private fun list(max: Int = Int.MAX_VALUE, check: Check): Check = { it is List<*> && it.size <= max && it.all(check) }
    private fun map(check: Check): Check = { v -> tree(v)?.values?.all(check) == true }
    private fun oneOf(vararg options: Any): Check = { it in options }
    private fun either(vararg checks: Check): Check = { v -> checks.any { it(v) } }
    private fun nullable(check: Check): Check = { it == null || check(it) }
    private val day: Check = { weekday(it) != null }
    private val mode: Check = { modeOf(it) != null }
    private val date: Check = { it is String && Dates.exists(it) }
    private val moment: Check = { it is String && instant.matches(it) }
    private val instant = Regex(
        "[0-9]{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12][0-9]|3[01]))?)?(?:T(?:(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9](?:\\.[0-9]+)?)?|24:00(?::00(?:\\.0+)?)?)(?:Z|[+-][0-9]{2}:?[0-9]{2})?)?",
    )
    private fun dated(check: Check): Check = { v -> tree(v)?.all { (k, x) -> date(k) && check(x) } == true }

    /** O primeiro campo fora do lugar: os de `need` têm de existir; os de `may`, só se vierem. */
    private fun field(v: Tree, need: Map<String, Check>, may: Map<String, Check> = emptyMap()): String? =
        need.entries.find { (k, check) -> k !in v || !check(v[k]) }?.key ?: may.entries.find { (k, check) -> k in v && !check(v[k]) }?.key

    private fun shape(need: Map<String, Check>, may: Map<String, Check> = emptyMap()): Check = { v -> tree(v)?.let { field(it, need, may) == null } == true }
    private fun each(names: String, check: Check): Map<String, Check> = names.split(" ").associateWith { check }

    private val labels = mapOf(
        "sets" to "séries", "reps" to "repetições", "mode" to "modo", "weight" to "carga", "name" to "nome", "date" to "data", "entries" to "exercícios",
        "startedAt" to "início", "endedAt" to "fim", "durationMin" to "duração",
    )
    private fun where(place: String, key: String) = "$place (${labels[key] ?: key})"

    // ---------- planos ----------

    private val exerciseNeed = mapOf("id" to str, "name" to str, "mode" to mode, "sets" to within(0.0, 100.0), "reps" to within(0.0, 100_000.0), "weight" to num)
    private val technique = oneOf("drop", "restpause")
    private val exerciseMay = mapOf("minutes" to num, "km" to num, "optional" to bool, "alternatives" to list(check = shape(mapOf("name" to str, "mode" to mode)))) +
        each("repMin repMax increment", num) + mapOf("perSide" to bool) + each("sideRestSeconds seconds restSeconds", num) +
        mapOf(
            "superset" to str, "supersetRest" to num, "tip" to str, "lockWeight" to bool, "wendler" to bool, "tm" to num, "tmSince" to date, "repHold" to num, "warmupSets" to within(0.0, 100.0),
            "finisher" to shape(mapOf("technique" to technique, "sets" to within(0.0, 100.0))), "toFailure" to either(oneOf(true, "all"), list(check = num)),
            "backoff" to shape(mapOf("percent" to num), mapOf("reps" to num)), "stack" to list(check = num),
        )
    private val planMay = each("description trainingTime createdAt updatedAt", str) + mapOf(
        "progression" to oneOf("double", "linear"),
        "rotation" to shape(mapOf("order" to list(check = either(day, oneOf("rest"))), "perWeek" to num), mapOf("restartAt" to moment, "startIndex" to within(0.0, 13.0))),
    )
    private val dayNeed = mapOf("name" to str, "exercises" to array)
    private val dayMay = mapOf("focus" to str, "optional" to bool, "note" to str, "second" to day)

    private fun plan(id: String, value: Any?): String? {
        val plan = tree(value) ?: return "plano \"$id\""
        val place = "plano \"${plan["name"] as? String ?: id}\""
        field(plan, mapOf("id" to { it == id }, "name" to str, "days" to obj), planMay)?.let { return where(place, it) }
        val days = tree(plan["days"])!!
        for (k in Weekday.entries.map { it.wire }) {
            val d = tree(days[k]) ?: return "$place, $k (dia ausente)"
            field(d, dayNeed, dayMay)?.let { return where("$place, $k", it) }
            (d["exercises"] as List<*>).forEachIndexed { i, ex ->
                val wrong = tree(ex).let { if (it == null) "vazio" else field(it, exerciseNeed, exerciseMay) }
                if (wrong != null) return where("$place, $k, exercício ${i + 1}", wrong)
            }
        }
        return null
    }

    // ---------- treinos ----------

    private val set = shape(
        mapOf("reps" to within(0.0, 1e6), "weight" to within(-1e5, 1e6), "kind" to oneOf("work", "warmup")),
        each("failure amrap backoff", bool) + mapOf("technique" to technique, "rpe" to num, "note" to str, "at" to moment),
    )
    private val entryNeed = mapOf("key" to str, "name" to str, "mode" to mode, "sets" to list(1000, set))
    private val entryMay = mapOf("cardio" to shape(mapOf("minutes" to num), each("km level", num)), "note" to str) + each("aggregated perSide added", bool) + mapOf("slot" to str, "slotDay" to day, "slotPlan" to str)
    private val workoutMay = mapOf("startedAt" to moment, "endedAt" to moment, "durationMin" to num, "planId" to str, "dayKey" to day) + each("dayName source importedFrom", str) + mapOf(
        "deload" to bool, "light" to str, "form" to map(num), "skipped" to list(check = str), "autoFinished" to bool,
        "heart" to shape(each("avg max min n", num), mapOf("watchMin" to num, "origin" to str)), "heartOff" to bool,
    )

    private fun workout(value: Any?, i: Int): String? {
        val w = tree(value)
        if (w == null || w["id"] !is String || !date(w["date"])) return "treino ${i + 1} (id ou data)"
        val place = "treino de ${w["date"]}"
        field(w, mapOf("entries" to array), workoutMay)?.let { return where(place, it) }
        for (item in w["entries"] as List<*>) {
            val e = tree(item)
            val wrong = if (e == null) "vazio" else field(e, entryNeed, entryMay)
            if (wrong != null) return where("$place, ${e?.get("name") as? String ?: "exercício"}", wrong)
        }
        return null
    }

    // ---------- o resto ----------

    private val settings = each(
        "restAutoStart restSound restVibrate trainingReminders restBackgroundNotification restBackgroundHintShown restCountdown keepScreenOn showIllustrations focusMode swipeSets weightButtons autoBackup " +
            "autoProgression weighBeforeWorkout autoWarmup volumeWarmup volumeBodyweight dailyForm previewBeforeStart autoNextExercise offerLeftovers recordTrophies recordHints reduceMotion activitiesKeepStreak " +
            "protocolEnabled doseReminders doseReminderDetails deloadSuggest autoHold streakHat snowGlobe compareSets weeklySetsOnHome recaps seasonalColors seasonalInWorkout",
        bool,
    ) + each("barWeight warmupRest forgottenMinutes examEveryWeeks newExerciseSets newExerciseReps deloadEvery photoReminderWeeks", num) +
        each("illustrationSize effortScale loadSource textScale weekStart accent theme seasonalTheme", str) + each("favorites keyLifts availableEquipment prizes", list(check = str)) + mapOf(
            "plates" to list(check = num), "dumbbells" to list(check = num), "barWeights" to map(num), "exerciseBars" to map(str), "exerciseSteps" to map(num), "watch" to map(bool),
            "customExercises" to list(check = shape(mapOf("name" to str, "group" to str), mapOf("equipment" to str))), "aliases" to map(list(check = str)),
            "warmupRamp" to list(check = shape(each("pct reps", num))), "weeklySetTargets" to map(shape(each("min max", num))), "deloadWeek" to date,
        )

    private val schedule: Check = { v -> tree(v)?.let { within(1.0, 3650.0)(it["every"]) || list(check = day)(it["weekdays"]) } == true }
    private val protocolItem = shape(
        mapOf("id" to str, "name" to str, "dose" to num, "unit" to str, "schedule" to schedule),
        each("category route", str) + each("fromWeek toWeek halfLifeHours", num) + mapOf(
            "timesPerDay" to within(0.0, 100.0), "times" to list(check = str), "perMl" to num, "stock" to shape(mapOf("amount" to num, "unit" to str, "since" to date), mapOf("openedAt" to str)), "note" to str,
        ),
    )

    /** Registros por id: a chave é o próprio id. */
    private fun byId(need: Map<String, Check>, may: Map<String, Check> = emptyMap()): Check =
        { v -> tree(v)?.all { (id, x) -> shape(need + mapOf("id" to { k: Any? -> k == id }), may)(x) } == true }

    // versões de teste da 3.0 gravavam o bônus como "sim"
    private val amounts = map(either(num, bool))

    private class Part(val key: String, val label: String, val required: Boolean, val check: Check)

    private val parts = listOf(
        Part("activePlanId", "plano ativo", true, nullable(str)),
        Part("checkins", "check-ins", true, dated(shape(mapOf("dayKey" to nullable(day))))),
        Part("water", "água", true, dated(num)),
        Part("measurements", "medidas do corpo", false, dated(map(num))),
        Part("dayNotes", "motivos de falta", false, dated(shape(mapOf("reason" to str), mapOf("text" to str)))),
        Part("moves", "treinos remarcados", false, dated(shape(mapOf("planId" to str, "day" to nullable(day)), mapOf("from" to date, "to" to date)))),
        Part("extraDays", "treinos a mais", false, dated(shape(mapOf("planId" to str, "days" to list(check = day))))),
        Part("activities", "atividades", false, byId(mapOf("date" to date, "kind" to str, "minutes" to num), mapOf("note" to str))),
        Part("protocols", "protocolo", false, byId(mapOf("name" to str, "startDate" to date, "items" to list(check = protocolItem)), mapOf("kind" to str, "weeks" to num, "endedOn" to date, "note" to str))),
        Part("doses", "doses", false, byId(mapOf("date" to date, "at" to str, "name" to str, "dose" to num, "unit" to str), each("route protocolId itemId site note", str) + mapOf("slot" to num))),
        Part("healthLog", "diário de saúde", false, byId(mapOf("date" to date, "kind" to str), mapOf(
            "symptoms" to list(check = str), "text" to str, "pressure" to shape(each("sys dia", num), mapOf("pulse" to num)), "exam" to list(check = shape(mapOf("name" to str, "value" to num), mapOf("unit" to str))),
        ))),
        Part("rpg", "modo RPG", false, shape(mapOf("enabled" to bool, "theme" to str, "path" to array, "points" to map(num)))),
    )

    private val game = listOf(
        Part("totalXP", "XP total", true, num), Part("baseXP", "XP inicial", false, num), Part("longestStreak", "maior sequência", true, num),
        Part("checkinXP", "XP dos check-ins", true, map(shape(mapOf("amount" to num, "full" to bool)))), Part("waterBonus", "bônus de água", true, amounts),
        Part("streakBonuses", "bônus de sequência", true, amounts), Part("challengeBonus", "desafios", false, map(num)), Part("achievements", "conquistas", true, map(str)),
        Part("freeMealRewards", "refeições livres", true, obj), Part("birthdayGreeted", "aniversários", true, obj), Part("nightCheckins", "check-ins da noite", true, obj),
        Part("activatedPlans", "planos ativados", true, obj), Part("bigWeightJump", "salto de peso", false, bool),
    )

    private val profile = each("name birthdate sex activityLevel tmbFormula", str) + each("heightCm weightKg targetWeightKg bodyFatPercent", nullable(num)) + mapOf(
        "waterGoalMl" to num, "weightGoal" to shape(mapOf("startWeight" to num, "targetWeight" to num, "startedAt" to date), mapOf("checkpoints" to map(str))),
    )

    private fun part(v: Tree, all: List<Part>): String? = all.find { if (it.key in v) !it.check(v[it.key]) else it.required }?.label

    private fun safe(v: Any?, depth: Int = 0): Boolean = depth <= DEPTH && when (v) {
        is Map<*, *> -> v.all { (k, x) -> k !in unsafe && safe(x, depth + 1) }
        is List<*> -> v.all { safe(it, depth + 1) }
        else -> true
    }

    fun problem(value: Any?): String? {
        val v = tree(value)
        if (v == null || v["schemaVersion"] != SCHEMA.toDouble() || !safe(v)) return "estrutura do arquivo"
        val person = tree(v["profile"]) ?: return "perfil"
        field(person, emptyMap(), profile)?.let { return "perfil ($it)" }
        val weighIns = person["weighIns"] as? List<*> ?: return "pesagens"
        weighIns.indexOfFirst { !shape(mapOf("date" to date, "weight" to num))(it) }.let { if (it >= 0) return "pesagem ${it + 1}" }
        for ((id, p) in tree(v["plans"]) ?: return "planos") plan(id, p)?.let { return it }
        (v["workouts"] as? List<*> ?: return "treinos").forEachIndexed { i, w -> workout(w, i)?.let { return it } }
        part(v, parts)?.let { return it }
        part(tree(v["gamification"]) ?: return "XP e conquistas", game)?.let { return it }
        field(tree(v["settings"]) ?: return "ajustes", mapOf("restSeconds" to num), settings)?.let { return "ajuste \"$it\"" }
        // carimbos: ausentes em backups antigos da 3.0
        if ("sync" in v && !shape(mapOf("changed" to map(str), "deleted" to map(str)))(v["sync"])) return "marcas de alteração"
        val meta = tree(v["meta"])
        if (meta == null || meta["hintsSeen"] !is Map<*, *>) return "dicas já vistas"
        return if (field(meta, emptyMap(), mapOf("lastBackupAt" to moment, "lastSeenVersion" to str)) != null) "data do último backup" else null
    }
}
