package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName
import java.io.File
import java.math.BigDecimal
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Os casos de tests/contratos/treino no motor em Kotlin. O contract.test.ts lê os mesmos arquivos. */
class ContractTest {
    private val folder = File(System.getProperty("training.cases"))
    private val index = JSONArray(File(folder, "indice.json").readText()).map { it as String }
    private fun read(file: File) = JSONArray(file.readText()).objects()
    private val cases = folder.listFiles { f -> f.extension == "json" && f.name != "indice.json" }!!.flatMap(::read)

    private fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }
    private fun JSONArray.strings(): List<String> = List(length()) { getString(it) }
    private fun JSONArray.numbers(): List<Double> = List(length()) { getDouble(it) }
    private fun JSONObject.text(key: String): String? = if (isNull(key)) null else getString(key)
    private fun JSONObject.number(key: String): Double? = if (isNull(key)) null else getDouble(key)
    private fun JSONObject.whole(key: String): Int? = if (isNull(key)) null else getInt(key)

    /** Um JSON com as chaves em ordem e os números sem zeros à direita, para comparar e para ler a diferença. */
    private fun show(value: Any?): String = when (value) {
        null, JSONObject.NULL -> "null"
        is JSONObject -> value.keySet().sorted().joinToString(", ", "{", "}") { "$it: ${show(value.get(it))}" }
        is Map<*, *> -> value.entries.sortedBy { it.key as String }.joinToString(", ", "{", "}") { "${it.key}: ${show(it.value)}" }
        is Iterable<*> -> value.joinToString(", ", "[", "]") { show(it) }
        is Number -> number(value)
        else -> value.toString()
    }

    private fun number(n: Number): String = BigDecimal(n.toString()).let { if (it.signum() == 0) "0" else it.stripTrailingZeros().toPlainString() }

    // ---------- leitura ----------

    private val line = Regex("(?:(\\d+)\\*)?(\\d+)x(\\d+(?:\\.\\d+)?)((?: \\S+)*)")

    private fun sets(lines: List<String>): List<TrainingSet> = lines.flatMap { text ->
        val (times, reps, weight, flags) = requireNotNull(line.matchEntire(text)) { "série \"$text\"" }.destructured
        var set = TrainingSet(reps.toInt(), weight.toDouble())
        for (flag in flags.split(" ").filter { it.isNotEmpty() }) set = when {
            flag == "aq" -> set.copy(kind = SetKind.WARMUP)
            flag == "drop" -> set.copy(technique = Technique.DROP)
            flag == "pausa" -> set.copy(technique = Technique.REST_PAUSE)
            flag == "backoff" -> set.copy(backoff = true)
            flag == "falha" -> set.copy(failure = true)
            flag == "plano" -> set.copy(failure = true, amrap = true)
            flag == "auto" -> set.copy(auto = true)
            flag.startsWith("rpe") -> set.copy(rpe = flag.drop(3).toDouble())
            else -> error("marca \"$flag\"")
        }
        List(times.ifEmpty { "1" }.toInt()) { set }
    }

    private fun write(s: TrainingSet): String = listOfNotNull(
        "${s.reps}x${number(s.weight)}", "aq".takeIf { s.kind == SetKind.WARMUP }, "drop".takeIf { s.technique == Technique.DROP },
        "pausa".takeIf { s.technique == Technique.REST_PAUSE }, "backoff".takeIf { s.backoff },
        if (s.amrap) "plano" else "falha".takeIf { s.failure }, "auto".takeIf { s.auto }, s.rpe?.let { "rpe${number(it)}" },
    ).joinToString(" ")

    private fun mode(o: JSONObject) = o.text("mode")?.let { m -> Mode.entries.first { it.wire == m } } ?: Mode.REPS
    private fun day(wire: String) = Weekday.entries.first { it.wire == wire }
    private fun light(o: JSONObject) = o.text("light")?.let { l -> LightKind.entries.first { it.wire == l } }

    private fun entry(o: JSONObject, name: String) = Entry(
        o.text("exercise") ?: name, mode(o), sets(o.getJSONArray("sets").strings()),
        perSide = o.optBoolean("perSide"), aggregated = o.optBoolean("aggregated"), slot = o.text("slot"),
        added = o.optBoolean("added"), slotDay = o.text("slotDay")?.let(::day), slotPlan = o.text("slotPlan"),
        cardio = o.optJSONObject("cardio")?.let { Cardio(it.getDouble("minutes"), it.getDouble("km"), it.whole("level")) },
    )

    private fun workout(o: JSONObject, i: Int, name: String) = Workout(
        id = "w${i.toString().padStart(3, '0')}", date = o.getString("date"), startedAt = o.text("at"), endedAt = o.text("end"), planId = o.text("plan") ?: "p1",
        entries = (o.optJSONArray("entries")?.objects() ?: listOf(o)).map { entry(it, name) },
        day = o.text("day")?.let(::day), light = light(o), deload = o.optBoolean("deload"),
        form = o.optJSONObject("form")?.let { DailyForm(it.whole("sono"), it.whole("energia"), it.whole("dor"), it.whole("estresse")) },
        durationMin = o.number("durationMin"), dayName = o.text("dayName"),
    )

    private fun workouts(list: JSONArray?, name: String) = list?.objects().orEmpty().mapIndexed { i, o -> workout(o, i, name) }

    private fun exercise(o: JSONObject, id: String) = PlanExercise(
        id = o.text("id") ?: id, name = o.getString("name"), mode = mode(o), sets = o.whole("sets") ?: 3, reps = o.whole("reps") ?: 10,
        weight = o.number("weight") ?: 20.0, repMin = o.whole("repMin"), repMax = o.whole("repMax"), seconds = o.whole("seconds"),
        increment = o.number("increment"), perSide = o.optBoolean("perSide"), lockWeight = o.optBoolean("lockWeight"),
        finisher = o.optJSONObject("finisher")?.let { f -> Finisher(Technique.entries.first { it.wire == f.getString("technique") }, f.getInt("sets")) },
        backoff = o.optJSONObject("backoff")?.let { Backoff(it.getDouble("percent"), it.whole("reps")) },
        toFailure = when (val f = o.opt("toFailure")) {
            null -> null
            true -> FailurePlan.Last
            "all" -> FailurePlan.All
            is JSONArray -> FailurePlan.Chosen(List(f.length()) { f.getInt(it) })
            else -> error("toFailure $f")
        },
        stack = o.optJSONArray("stack")?.numbers(), warmupSets = o.whole("warmupSets") ?: 0,
        follows531 = o.optBoolean("wendler"), trainingMax = o.number("tm"), trainingMaxSince = o.text("tmSince"),
        optional = o.optBoolean("optional"), minutes = o.number("minutes") ?: 20.0, km = o.number("km") ?: 0.0, restSeconds = o.whole("restSeconds"), superset = o.text("superset"),
        supersetRest = o.whole("supersetRest"), sideRestSeconds = o.whole("sideRestSeconds"), repHold = o.whole("repHold"), tip = o.text("tip"),
        alternatives = o.optJSONArray("alternatives")?.objects().orEmpty().map { Alternative(it.getString("name"), mode(it)) },
    )

    private val known = setOf("dumbbells", "exerciseSteps", "deloadWeek", "loadSource", "autoWarmup", "plates", "barWeight", "deloadEvery", "deloadSuggest", "weekStart", "volumeWarmup", "volumeBodyweight", "weeklySetTargets", "restSeconds", "warmupRest", "newExerciseSets", "newExerciseReps", "activitiesKeepStreak")

    private fun settings(o: JSONObject?): TrainingSettings {
        if (o == null) return TrainingSettings()
        assertEquals("preferência que este leitor não conhece", emptySet<String>(), o.keySet() - known)
        return TrainingSettings(
            source = o.text("loadSource")?.let { s -> LoadSource.entries.first { it.wire == s } } ?: LoadSource.AUTO,
            steps = o.optJSONObject("exerciseSteps")?.let { s -> s.keySet().associateWith { s.getDouble(it) } }.orEmpty(),
            dumbbells = o.optJSONArray("dumbbells")?.numbers().orEmpty(), plates = o.optJSONArray("plates")?.numbers().orEmpty(),
            barWeight = o.number("barWeight"), autoWarmup = o.optBoolean("autoWarmup"), deloadWeek = o.text("deloadWeek"),
            weekStart = o.text("weekStart")?.let { s -> WeekStart.entries.first { it.wire == s } } ?: WeekStart.MONDAY,
            deloadEvery = o.whole("deloadEvery") ?: 0, deloadSuggest = o.optBoolean("deloadSuggest", true),
            restSeconds = o.whole("restSeconds") ?: 90, warmupRest = o.whole("warmupRest"), newSets = o.whole("newExerciseSets") ?: 0, newReps = o.whole("newExerciseReps") ?: 0,
        )
    }

    private fun plan(c: JSONObject, exercise: JSONObject? = c.optJSONObject("exercise")): Plan {
        val days = c.optJSONObject("plan")?.getJSONObject("days")
        val exercises = days?.keySet()?.associate { d -> day(d) to days.getJSONArray(d).objects().mapIndexed { i, o -> exercise(o, "$d-$i") } }
            ?: mapOf(Weekday.MON to listOf(exercise(exercise!!, "SEG-0")))
        return Plan("p1", exercises, c.optBoolean("linear"))
    }

    // ---------- execução ----------

    private fun decision(d: Decision?): Map<String, Any?>? = d?.let {
        val pause = it.pause?.let { p -> listOfNotNull("days" to p.days, p.up?.let { up -> "up" to up }, p.down?.let { down -> "down" to down }).toMap() }
        mapOf("kind" to it.kind.wire, "weight" to it.weight, "reps" to it.reps, "code" to it.reason.name, "text" to DecisionText.of(it)) +
            (if (pause == null) emptyMap() else mapOf("pause" to pause))
    }

    private fun open(c: JSONObject, plan: Plan, history: List<Workout>, date: String, light: LightKind?): OpenExercise {
        val data = TrainingData(history, listOf(plan), settings(c.optJSONObject("settings")))
        val at = c.optJSONObject("open")
        val day = at?.let { day(it.getString("day")) } ?: Weekday.MON
        val i = at?.let { o -> plan.days.getValue(day).indexOfFirst { it.id == o.getString("id") } } ?: 0
        val ex = Opening.open(data, "p1", day, date)[i]
        return if (light == null) ex else Opening.lighten(ex, light, data.settings)
    }

    private fun opening(c: JSONObject, light: LightKind? = light(c), history: List<Workout>? = null): OpenExercise {
        val plan = plan(c)
        val id = c.optJSONObject("open")
        val name = (if (id == null) plan.days.values.first().first() else plan.days.values.flatten().first { it.id == id.getString("id") }).name
        return open(c, plan, history ?: workouts(c.getJSONArray("history"), name), c.getString("today"), light)
    }

    private fun simulate(c: JSONObject): List<String> {
        val name = c.getJSONObject("exercise").getString("name")
        val made = workouts(c.optJSONArray("history"), name).toMutableList()
        val exercise = JSONObject(c.getJSONObject("exercise").toString())
        return c.getJSONArray("steps").objects().map { step ->
            step.optJSONArray("stack")?.let { exercise.put("stack", it) }
            val plan = plan(c, exercise)
            val how = step.getString("do").split(" ")
            val light = how.getOrNull(1)?.let { l -> LightKind.entries.first { it.wire == l } }
            val ex = open(c, plan, made, step.getString("on"), light)
            val top = plan.days.values.first().first()
            val (min, max) = top.repMin!! to top.repMax!!
            val work = ex.sets.filter { it.kind == SetKind.WORK }
            val done = work.mapIndexed { i, s ->
                val last = i == work.lastIndex
                s.copy(reps = when (how[0]) {
                    "topo" -> max
                    "quase" -> if (last) max - 1 else max
                    "base" -> min
                    "abaixo" -> if (last) min - 1 else min
                    else -> error("conduta \"${how[0]}\"")
                })
            }
            made += Workout("w${made.size.toString().padStart(3, '0')}", step.getString("on"), listOf(Entry(name, Mode.REPS, done)), planId = "p1", light = light)
            "${work.size}*${write(ex.sets.last())} ${ex.decision?.reason?.name ?: "-"}"
        }
    }

    private fun measures(c: JSONObject): Map<String, Any?> {
        val list = workouts(c.getJSONArray("history"), c.getJSONObject("exercise").getString("name"))
        val w = list.last()
        val e = w.entries.first()
        val body = c.number("bodyWeight")?.let { kg -> VolumeOptions(bodyAt = { Metrics.bodyWeightAt(emptyList(), kg, it) }) }
        return mapOf(
            "volume" to Metrics.volume(e, body, w.date), "best" to Metrics.bestSet(e)?.let(::write), "oneRepMax" to Metrics.bestOneRepMax(e)?.value,
            "records" to Metrics.records(list, w, e).map { it.wire }, "trend" to Metrics.compareWithLast(list, w, e)?.trend?.wire,
        )
    }

    /** Igual ao `tidy` do testing-contract.ts. */
    private fun tidy(n: Double?): Double? = n?.let { Math.round(it * 10_000) / 10_000.0 }

    private fun health(o: JSONObject): Map<String, Any?> {
        val (kg, cm) = o.getDouble("weightKg") to o.getDouble("heightCm")
        val age = o.getInt("age")
        val sex = Sex.entries.first { it.wire == o.getString("sex") }
        val activity = ActivityLevel.entries.first { it.wire == o.getString("activity") }
        val metabolism = Health.mifflin(kg, cm, age, sex)!!
        val bmi = Health.bmi(kg, cm)!!
        return mapOf(
            "mifflin" to tidy(metabolism), "harris" to tidy(Health.harrisBenedict(kg, cm, age, sex)), "katch" to tidy(Health.katchMcArdle(kg, o.number("fatPercent"))),
            "daily" to tidy(Health.dailyBurn(metabolism, activity)), "bmi" to round1(bmi), "bmiLabel" to if (Health.bmiApplies(age)) Health.bmiLabel(bmi) else null,
            "ideal" to Health.idealWeight(cm)!!.let { listOf(it.min, it.max) }, "waterMl" to Health.waterGoalMl(kg, activity, o.number("waterMl")),
        )
    }

    private fun calories(c: JSONObject): Map<String, Any?>? = Calories.of(workout(c.getJSONObject("workout"), 0, ""), c.getDouble("bodyWeight"), c.getInt("restSeconds"))
        ?.let { mapOf("kcal" to it.kcal, "measured" to it.measured, "strengthMinutes" to it.strengthMinutes) }

    private fun pace(c: JSONObject): Map<String, Any?>? {
        val goal = c.optJSONArray("goal")?.let { WeightGoal(it.getDouble(0), it.getDouble(1)) }
        val list = c.getJSONArray("weighIns").strings().map { WeighIn(it.take(10), it.drop(11).toDouble()) }
        return Health.weightPace(list, c.getString("today"), goal)
            ?.let { mapOf("kg" to it.kgPerWeek, "percent" to it.percentPerWeek, "status" to it.status.text, "range" to it.range, "weighIns" to it.weighIns) }
    }

    /** O grupo de cada exercício da biblioteca, como a página o conhece. */
    private val groups by lazy { read(File(folder, "gerados/nomes.json")).mapNotNull { o -> o.text("group")?.let { ExerciseName.key(o.getString("name")) to it } }.toMap() }

    private fun query(c: JSONObject): Any? {
        val body = c.optJSONObject("body") ?: JSONObject()
        val options = c.optJSONObject("settings") ?: JSONObject()
        val weighIns = body.optJSONArray("weighIns")?.strings().orEmpty().map { WeighIn(it.take(10), it.drop(11).toDouble()) }
        val kg = body.number("weightKg")
        val data = QueryData(
            TrainingData(workouts(c.getJSONArray("history"), ""), settings = settings(options)), groups, weighIns, kg,
            Sex.entries.first { it.wire == (body.text("sex") ?: "") }, body.optJSONArray("goal")?.let { WeightGoal(it.getDouble(0), it.getDouble(1)) },
            VolumeOptions(options.optBoolean("volumeWarmup"), if (options.optBoolean("volumeBodyweight")) { date -> Metrics.bodyWeightAt(weighIns, kg, date) } else null),
            c.optJSONArray("checkins")?.strings().orEmpty().toSet(),
            options.optJSONObject("weeklySetTargets")?.let { t -> t.keySet().associateWith { g -> t.getJSONObject(g).let { SetRange(it.getDouble("min"), it.getDouble("max")) } } }.orEmpty(),
        )
        val zone = TimeZone.getTimeZone(c.text("timeZone") ?: "America/Sao_Paulo")
        val all = QueryAnswers.of(data, Moment(Dates.instant(c.getString("now"), zone)!!, zone))
        val what = c.text("what") ?: return all
        require(what in all) { "consulta \"$what\"" }
        return all[what]
    }

    private fun session(c: JSONObject, want: JSONObject?): Any? {
        fun planOf(days: JSONObject, id: String) = Plan(
            id, days.keySet().associate { d -> day(d) to days.getJSONArray(d).objects().mapIndexed { i, o -> exercise(o, "$d-$i") } }, c.optBoolean("linear"),
            Weekday.entries.associateWith { c.optJSONObject("names")?.text(it.wire) ?: "Treino ${it.wire}" },
        )
        val plans = listOfNotNull(planOf(c.getJSONObject("days"), "p1"), c.optJSONObject("other")?.let { planOf(it, "p2") })
        val zone = TimeZone.getTimeZone(c.text("timeZone") ?: "America/Sao_Paulo")
        val start = c.optJSONObject("start") ?: JSONObject()
        val all = SessionScript(TrainingData(workouts(c.optJSONArray("history"), ""), plans, settings(c.optJSONObject("settings")), "p1"), zone, { groups[ExerciseName.key(it)] == "Cardio" }, { sets(listOf(it)).single() }).run(SessionAsk(
            "p1", day(start.text("day") ?: "SEG"), Dates.instant(c.getString("now"), zone)!!, c.getJSONArray("do").map { a -> (a as JSONArray).toList().let { Action(it[0] as String, it.drop(1)) } },
            start.optBoolean("free"), start.optJSONObject("past")?.let { PastDay(it.getString("date"), it.getString("time"), it.getInt("minutes")) },
        ))
        return if (want == null) all else all?.filterKeys { want.has(it) }
    }

    private fun <T> JSONObject.map(key: String, read: (JSONObject, String) -> T): Map<String, T> = optJSONObject(key)?.let { o -> o.keySet().associateWith { read(o, it) } }.orEmpty()

    private fun rewardPlan(o: JSONObject): Plan {
        val days = o.getJSONObject("days")
        fun texts(key: String) = Weekday.entries.associateWith { o.optJSONObject(key)?.text(it.wire).orEmpty() }
        return Plan(
            o.getString("id"), days.keySet().associate { d -> day(d) to days.getJSONArray(d).strings().mapIndexed { i, n -> PlanExercise("$d-$i", n, 3, 10, 20.0) } }, false, texts("names"), texts("focus"), o.optJSONArray("optional")?.strings().orEmpty().map(::day).toSet(),
            o.optJSONObject("rotation")?.let { r -> Rotation(r.getJSONArray("order").strings().map { s -> if (s == "rest") null else day(s) }, r.getInt("perWeek"), r.text("restartAt"), r.whole("startIndex")) },
        )
    }

    private fun rewards(c: JSONObject, want: JSONObject?): Any {
        val s = c.optJSONObject("state") ?: JSONObject()
        val g = s.optJSONObject("gamification") ?: JSONObject()
        val rpg = s.optJSONObject("rpg") ?: JSONObject()
        val plans = c.optJSONArray("plans")?.objects().orEmpty().map(::rewardPlan)
        val data = RewardData(
            TrainingData(workouts(c.optJSONArray("history"), ""), plans, settings(c.optJSONObject("settings")), if (c.has("active")) c.text("active") else plans.firstOrNull()?.id), groups,
            s.optJSONArray("weighIns")?.strings().orEmpty().map { WeighIn(it.take(10), it.drop(11).toDouble()) }, s.number("weightKg") ?: 80.0, s.text("name").orEmpty(), s.text("birthdate").orEmpty(),
            chosenWaterMl = s.number("waterGoalMl"), goal = s.optJSONArray("goal")?.let { WeightGoal(it.getDouble(0), it.getDouble(1)) },
            checkins = s.map("checkins") { o, k -> o.getJSONObject(k).text("dayKey")?.let(::day) }, notes = s.map("dayNotes") { o, k -> o.getJSONObject(k).getString("reason") },
            moves = s.map("moves") { o, k -> o.getJSONObject(k).let { DayMove(it.getString("planId"), it.text("day")?.let(::day), it.text("from"), it.text("to")) } },
            extras = s.map("extraDays") { o, k -> o.getJSONObject(k).let { DateExtra(it.getString("planId"), it.getJSONArray("days").strings().map(::day)) } },
            activityDays = s.optJSONArray("activities")?.strings().orEmpty().toSet(), activitiesKeepStreak = c.optJSONObject("settings")?.optBoolean("activitiesKeepStreak") ?: false, water = s.map("water", JSONObject::getInt),
            game = Game(
                g.whole("totalXP") ?: 0, g.whole("baseXP") ?: 0, g.whole("longestStreak") ?: 0, g.map("checkinXP") { o, k -> o.getJSONObject(k).let { CheckinXp(it.getInt("amount"), it.getBoolean("full")) } }, g.map("waterBonus", JSONObject::getInt),
                g.map("streakBonuses", JSONObject::getInt), g.map("challengeBonus", JSONObject::getInt), achievements = g.map("achievements", JSONObject::getString), bigJump = g.optBoolean("bigWeightJump"),
            ),
            rpg = RpgState(rpg.optBoolean("enabled"), rpg.optJSONArray("path")?.objects().orEmpty().map { it.getString("classId") }, rpg.map("points", JSONObject::getInt), rpg.optJSONObject("celebrated")?.let { it.getString("classId") to it.getInt("level") }),
        )
        val zone = TimeZone.getTimeZone(c.text("timeZone") ?: "America/Sao_Paulo")
        val all = RewardScript(data, zone).run(RewardAsk(Dates.instant(c.getString("now"), zone)!!, c.getJSONArray("do").map { a -> (a as JSONArray).toList().let { Action(it[0] as String, it.drop(1)) } }, c.text("from")))
        return if (want == null) all - "catalogo" else all.filterKeys { want.has(it) }
    }

    private fun plans(c: JSONObject, want: JSONObject?): Any {
        val plans = c.getJSONArray("plans").objects().map { o ->
            val days = o.getJSONObject("days")
            val about = o.optJSONObject("about") ?: JSONObject()
            val base = Plan(
                o.getString("id"), emptyMap(), o.optBoolean("linear"),
                rotation = o.optJSONObject("rotation")?.let { r -> Rotation(r.getJSONArray("order").strings().map { s -> if (s == "rest") null else day(s) }, r.getInt("perWeek"), r.text("restartAt"), r.whole("startIndex")) },
                name = o.text("name") ?: "Plano", createdAt = "2026-10-01", updatedAt = "2026-10-01",
            )
            Weekday.entries.fold(base) { p, d ->
                val a = about.optJSONObject(d.wire) ?: JSONObject()
                p.with(d, PlanDay(a.text("name").orEmpty(), a.text("focus").orEmpty(), a.optBoolean("optional"), days.optJSONArray(d.wire)?.objects().orEmpty().mapIndexed { i, x -> exercise(x, "${d.wire}-$i") }, a.text("note"), a.text("second")?.let(::day)))
            }
        }
        val zone = TimeZone.getTimeZone(c.text("timeZone") ?: "America/Sao_Paulo")
        val all = PlanScript(TrainingData(workouts(c.optJSONArray("history"), ""), plans, activePlanId = plans.firstOrNull()?.id), zone) { groups[ExerciseName.key(it)] == "Cardio" }
            .run(PlanAsk(Dates.instant(c.getString("now"), zone)!!, c.text("open") ?: plans.firstOrNull()?.id, c.getJSONArray("do").map { a -> (a as JSONArray).toList().let { Action(it[0] as String, it.drop(1)) } }))
        return if (want == null) all else all.filterKeys { want.has(it) }
    }

    private val weekdays = listOf("segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo")

    private fun dates(c: JSONObject): Map<String, Any?> {
        val instant = java.time.Instant.parse(c.getString("instant")).toEpochMilli()
        val key = Dates.keyAt(instant, TimeZone.getTimeZone(c.getString("timeZone")))
        val start = WeekStart.entries.first { it.wire == c.getString("weekStart") }
        return mapOf("key" to key, "later" to Dates.addDays(key, c.getInt("plus")), "week" to Dates.weekStart(key, start), "weekday" to weekdays[Dates.weekday(key)])
    }

    private fun deload(c: JSONObject): Map<String, Any?>? =
        Deload.suggest(TrainingData(workouts(c.getJSONArray("history"), ""), settings = settings(c.optJSONObject("settings"))), c.getString("today"))
            ?.let { mapOf("reason" to it.reason.wire, "week" to it.week, "text" to it.text) }

    /** O resultado e o esperado. Um tipo novo de caso derruba o teste, em vez de ser pulado. */
    private fun run(c: JSONObject): Pair<String, String> {
        assertEquals(c.getString("id"), 1, c.getInt("schema"))
        val want = c.opt("expected")
        return when (val kind = c.getString("kind")) {
            "abertura" -> {
                val ex = opening(c)
                val expected = want as JSONObject
                show(mapOf("sets" to ex.sets.map(::write), "decision" to decision(ex.decision))) to
                    show(mapOf("sets" to sets(expected.getJSONArray("sets").strings()).map(::write), "decision" to expected.get("decision")))
            }
            "simulacao" -> show(simulate(c)) to show(c.getJSONArray("steps").objects().map { it.getString("open") })
            "medidas" -> show(measures(c)) to show(want)
            "saude" -> show(health(c.getJSONObject("body"))) to show(want)
            "calorias" -> show(calories(c)) to show(want)
            "ritmo" -> show(pace(c)) to show(want)
            "faixa" -> show(Metrics.oneRepMaxRange(c.getDouble("weight"), c.getInt("reps"))?.toList()) to show(want)
            "consulta" -> show(query(c)) to show(want)
            "sessao" -> show(session(c, want as? JSONObject)) to show(want)
            "recompensas" -> show(rewards(c, want as? JSONObject)) to show(want)
            "planos" -> show(plans(c, want as? JSONObject)) to show(want)
            "datas" -> show(dates(c)) to show(want)
            "deload" -> show(deload(c)) to show(want)
            else -> error("tipo de caso desconhecido: $kind")
        }
    }

    /** Roda tudo e mostra todas as diferenças de uma vez, cada uma com o id. */
    private fun check(list: List<JSONObject>) {
        val wrong = list.mapNotNull { c ->
            val (got, want) = runCatching { run(c) }.getOrElse { it.toString() to "sem erro" }
            if (got == want) null else "${c.getString("id")}\n  esperado: $want\n  veio:     $got"
        }
        assertTrue("${wrong.size} de ${list.size} casos diferentes:\n${wrong.take(20).joinToString("\n")}", wrong.isEmpty())
    }

    // ---------- testes ----------

    @Test
    fun nenhumCasoFicaDeFora() {
        assertEquals(index.sorted(), cases.map { it.getString("id") }.sorted())
        assertEquals(index.size, index.toSet().size)
    }

    @Test
    fun casosEscolhidos() = check(cases)

    @Test
    fun casosSorteadosIguaisAosDoTypeScript() {
        for (name in listOf("aberturas", "medidas", "saude", "consultas", "sessoes", "recompensas", "planos")) check(read(File(folder, "gerados/$name.json")).also { assertTrue(it.size >= 150) })
    }

    @Test
    fun oQueONomeDizEmTodaABiblioteca() {
        val rows = read(File(folder, "gerados/nomes.json"))
        assertTrue(rows.size > 100)
        for (row in rows) {
            val name = row.getString("name")
            val yes = listOfNotNull(
                "assisted".takeIf { ExerciseName.assisted(ExerciseName.key(name)) }, "bodyweight".takeIf { Load.isBodyweight(name) },
                "barbell".takeIf { Equipment.isBarbell(name) }, "dumbbells".takeIf { Equipment.usesDumbbells(name) },
                "compound".takeIf { Equipment.isCompound(name) }, "lifts".takeIf { Metrics.liftsBodyweight(name) },
            )
            assertEquals(name, row.getJSONArray("is").strings(), yes)
            assertEquals(name, row.text("lift"), Strength.liftOf(name)?.wire)
            assertEquals(name, row.getString("bar"), Equipment.barKind(name, TrainingSettings()).wire)
        }
    }

    @Test
    fun instantesIsoComoNoJavaScript() {
        val zone = TimeZone.getTimeZone("America/Sao_Paulo")
        for (text in listOf("2026-10-15T13:00:00.000Z", "2026-10-15T13:00:00Z", "2026-10-15T10:00:00-03:00", "2026-10-15T10:00:00", "2026-10-15T18:30+05:30")) {
            assertEquals(text, java.time.Instant.parse("2026-10-15T13:00:00Z").toEpochMilli(), Dates.instant(text, zone))
        }
        assertEquals("2026-10-15 10:00", Dates.minuteAt(Dates.at("2026-10-15", 10, zone), zone))
        for (text in listOf("", "ontem", "2026-13-01T10:00:00Z")) assertEquals(text, null, Dates.instant(text, zone))
        // o dia em que o relógio pula uma hora
        val york = TimeZone.getTimeZone("America/New_York")
        assertEquals(java.time.ZonedDateTime.of(2026, 3, 8, 19, 0, 0, 0, york.toZoneId()).toInstant().toEpochMilli(), Dates.at("2026-03-08", 19, york))
    }

    @Test
    fun fusoDoAparelhoNaoMudaNada() {
        val before = TimeZone.getDefault()
        try {
            for (zone in listOf("Pacific/Kiritimati", "America/Sao_Paulo", "Pacific/Pago_Pago")) {
                TimeZone.setDefault(TimeZone.getTimeZone(zone))
                check(cases)
            }
        } finally {
            TimeZone.setDefault(before)
        }
    }

    @Test
    fun propriedadesGerais() {
        for (c in read(File(folder, "gerados/aberturas.json"))) {
            val id = c.getString("id")
            val plan = plan(c).days.getValue(Weekday.MON).first()
            fun work(ex: OpenExercise) = ex.sets.filter { it.kind == SetKind.WORK }
            val open = opening(c)
            val d = open.decision
            // a carga pertence ao equipamento
            plan.stack?.takeIf { d != null && d.reason != Reason.CYCLE_WITHOUT_MAX }?.let { stack -> work(open).forEach { assertTrue("$id ${it.weight}", it.weight in stack || it.weight == 0.0) } }
            // a explicação corresponde à decisão final
            when (d?.kind) {
                DecisionKind.UP -> assertTrue(id, d.reason in setOf(Reason.MORE_LOAD, Reason.LESS_ASSISTANCE, Reason.NO_ASSISTANCE, Reason.MORE_REPS))
                DecisionKind.DELOAD -> assertEquals(id, Reason.STALLED, d.reason)
                else -> Unit
            }
            // sessão excluída não promove aumento
            val onlyLight = workouts(c.getJSONArray("history"), plan.name).map { it.copy(light = LightKind.LOAD) }
            assertEquals(id, DecisionKind.KEEP, opening(c, history = onlyLight).decision?.kind ?: DecisionKind.KEEP)
            // o dia leve não aumenta a dificuldade
            val normal = work(opening(c, light = null))
            val lighter = work(opening(c, light = LightKind.LOAD))
            assertTrue(id, lighter.size <= normal.size)
            lighter.zip(normal).forEach { (a, b) -> assertTrue(id, if (Load.isAssisted(plan.name)) a.weight >= b.weight else a.weight <= b.weight) }
        }
    }

    @Test
    fun meioPassoSempreSobe() {
        assertEquals(0.13, roundKg(0.125), 0.0)
        assertEquals(41.25, roundKg(41.25), 0.0)
        assertEquals("2,5", decimal(2.5))
        assertEquals("40", decimal(40.0))
        assertEquals("41,25", decimal(41.25))
        assertEquals(35.0, Load.nearest(37.5, listOf(30.0, 35.0, 40.0)), 0.0)
        assertEquals(40.0, Load.nearest(37.6, listOf(30.0, 35.0, 40.0)), 0.0)
    }

    @Test
    fun datasDeIdaEVoltaPorSeculos() {
        var key = "1999-12-31"
        for (day in Dates.toEpochDay(key)..Dates.toEpochDay("2101-01-01")) {
            assertEquals(day, Dates.toEpochDay(Dates.fromEpochDay(day)))
            assertEquals(java.time.LocalDate.ofEpochDay(day).toString(), Dates.fromEpochDay(day))
        }
        key = Dates.addDays(key, 1)
        assertEquals("2000-01-01", key)
    }
}
