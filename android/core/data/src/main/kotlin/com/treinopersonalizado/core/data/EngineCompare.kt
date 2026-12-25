package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.Action
import com.treinopersonalizado.core.training.ActivityLevel
import com.treinopersonalizado.core.training.Alternative
import com.treinopersonalizado.core.training.Backoff
import com.treinopersonalizado.core.training.BarKind
import com.treinopersonalizado.core.training.Cardio
import com.treinopersonalizado.core.training.CheckinXp
import com.treinopersonalizado.core.training.DailyForm
import com.treinopersonalizado.core.training.DateExtra
import com.treinopersonalizado.core.training.DayMove
import com.treinopersonalizado.core.training.Decision
import com.treinopersonalizado.core.training.DecisionText
import com.treinopersonalizado.core.training.Deload
import com.treinopersonalizado.core.training.Entry
import com.treinopersonalizado.core.training.FailurePlan
import com.treinopersonalizado.core.training.Finisher
import com.treinopersonalizado.core.training.Game
import com.treinopersonalizado.core.training.LightKind
import com.treinopersonalizado.core.training.LoadSource
import com.treinopersonalizado.core.training.Metrics
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.Moment
import com.treinopersonalizado.core.training.Opening
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.PlanExercise
import com.treinopersonalizado.core.training.QueryAnswers
import com.treinopersonalizado.core.training.QueryData
import com.treinopersonalizado.core.training.RampStep
import com.treinopersonalizado.core.training.RewardAsk
import com.treinopersonalizado.core.training.RewardData
import com.treinopersonalizado.core.training.RewardScript
import com.treinopersonalizado.core.training.Rotation
import com.treinopersonalizado.core.training.RpgState
import com.treinopersonalizado.core.training.SessionAsk
import com.treinopersonalizado.core.training.SessionScript
import com.treinopersonalizado.core.training.SetKind
import com.treinopersonalizado.core.training.SetRange
import com.treinopersonalizado.core.training.Sex
import com.treinopersonalizado.core.training.Technique
import com.treinopersonalizado.core.training.TrainingData
import com.treinopersonalizado.core.training.TrainingSet
import com.treinopersonalizado.core.training.TrainingSettings
import com.treinopersonalizado.core.training.VolumeOptions
import com.treinopersonalizado.core.training.WeekStart
import com.treinopersonalizado.core.training.Weekday
import com.treinopersonalizado.core.training.WeighIn
import com.treinopersonalizado.core.training.WeightGoal
import com.treinopersonalizado.core.training.Workout
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

/**
 * KT15: responde com o motor em Kotlin às perguntas que a página já respondeu com o dela, para comparar.
 * Só lê o que recebe: não abre o banco, não grava e não avisa nada. O pedido vem de engine-compare.ts.
 */
object EngineCompare {
    fun answer(ask: JSONObject): JSONObject {
        val json = ask.getJSONObject("data")
        val data = TrainingData(json.objects("workouts").map(::workout), json.objects("plans").map(::plan), settings(json.getJSONObject("settings")), json.text("activePlanId"))
        val zone = TimeZone.getTimeZone(ask.getString("timeZone"))
        val cardio = json.getJSONArray("cardio").let { a -> List(a.length()) { ExerciseName.key(a.getString(it)) } }.toSet()
        val body = body(json)
        return JSONObject()
            .put("openings", list(ask.objects("openings").map { o ->
                val seen = data.copy(workouts = data.workouts.take(o.getInt("take")))
                val light = o.text("light")?.let { l -> LightKind.entries.first { it.wire == l } }
                list(Opening.open(seen, o.getString("plan"), day(o.getString("day")), o.getString("date")).map { ex ->
                    val shown = if (light == null) ex else Opening.lighten(ex, light, data.settings)
                    JSONObject().put("sets", list(shown.sets.map(::write))).put("decision", shown.decision?.let(::decision) ?: JSONObject.NULL)
                })
            }))
            .put("measures", list(data.workouts.map { w ->
                list(w.entries.map { e ->
                    JSONObject()
                        .put("volume", Metrics.volume(e, body, w.date))
                        .put("best", Metrics.bestSet(e)?.let(::write) ?: JSONObject.NULL)
                        .put("oneRepMax", Metrics.bestOneRepMax(e)?.value ?: JSONObject.NULL)
                        .put("records", list(Metrics.records(data.workouts, w, e).map { it.wire }))
                        .put("trend", Metrics.compareWithLast(data.workouts, w, e)?.trend?.wire ?: JSONObject.NULL)
                })
            }))
            .put("deload", Deload.suggest(data, ask.getString("today"))?.text ?: JSONObject.NULL)
            .put("queries", JSONObject.wrap(QueryAnswers.of(queries(json, data, body), Moment(ask.getLong("now"), zone))))
            .put("sessions", list(ask.objects("sessions").map { o ->
                val seen = data.copy(workouts = data.workouts.take(o.getInt("take")))
                val run = SessionScript(seen, zone, { ExerciseName.key(it) in cardio }).run(SessionAsk(o.getString("plan"), day(o.getString("day")), o.getLong("now"), actions(o.getJSONArray("actions")), name = o.text("name")))
                run?.let { JSONObject.wrap(it)!! } ?: JSONObject.NULL
            }))
            .put("rewards", RewardScript(rewards(json, data), zone).let { script ->
                list(ask.objects("rewards").map { JSONObject.wrap(script.run(RewardAsk(it.getLong("now"), actions(it.getJSONArray("actions")), it.text("from"))))!! })
            })
    }

    private fun actions(list: JSONArray): List<Action> = List(list.length()) { i ->
        val a = list.getJSONArray(i)
        Action(a.getString(0), List(a.length() - 1) { j ->
            when (val v = a.get(j + 1)) {
                JSONObject.NULL -> null
                is JSONObject -> v.fieldNames().associateWith(v::get)
                is JSONArray -> List(v.length(), v::get)
                else -> v
            }
        })
    }

    private fun list(items: List<Any>) = JSONArray(items)

    private fun decision(d: Decision) = JSONObject().put("kind", d.kind.wire).put("weight", d.weight).put("reps", d.reps).put("text", DecisionText.of(d)).also { o ->
        d.pause?.let { p ->
            o.put("days", p.days)
            p.up?.let { o.put("up", it) }
            p.down?.let { o.put("down", it) }
        }
    }

    private fun write(s: TrainingSet) = SessionScript.write(s)

    // ---------- os dados do app, só o que o motor lê ----------

    private fun JSONObject.objects(key: String): List<JSONObject> = optJSONArray(key)?.let { a -> List(a.length()) { a.getJSONObject(it) } }.orEmpty()
    private fun JSONObject.numbers(key: String): List<Double> = optJSONArray(key)?.let { a -> List(a.length()) { a.getDouble(it) } }.orEmpty()
    private fun JSONObject.text(key: String): String? = if (isNull(key)) null else getString(key)
    private fun JSONObject.number(key: String): Double? = if (isNull(key)) null else getDouble(key)
    private fun JSONObject.whole(key: String): Int? = if (isNull(key)) null else getInt(key)
    private fun JSONObject.fieldNames(): List<String> = keys().asSequence().toList()

    private fun day(wire: String) = Weekday.entries.first { it.wire == wire }
    private fun mode(o: JSONObject) = o.getString("mode").let { m -> Mode.entries.first { it.wire == m } }
    private fun technique(wire: String) = Technique.entries.first { it.wire == wire }

    private fun set(o: JSONObject) = TrainingSet(
        reps = o.getInt("reps"), weight = o.getDouble("weight"), kind = if (o.getString("kind") == SetKind.WARMUP.wire) SetKind.WARMUP else SetKind.WORK,
        failure = o.optBoolean("failure"), amrap = o.optBoolean("amrap"), backoff = o.optBoolean("backoff"), technique = o.text("technique")?.let(::technique), rpe = o.number("rpe"), at = o.text("at"), note = o.text("note"),
    )

    private fun entry(o: JSONObject) = Entry(
        name = o.getString("name"), mode = mode(o), sets = o.objects("sets").map(::set), key = o.getString("key"), perSide = o.optBoolean("perSide"),
        aggregated = o.optBoolean("aggregated"), added = o.optBoolean("added"), slot = o.text("slot"), slotDay = o.text("slotDay")?.let(::day), slotPlan = o.text("slotPlan"),
        cardio = o.optJSONObject("cardio")?.let { Cardio(it.number("minutes") ?: 0.0, it.number("km") ?: 0.0, it.whole("level")) }, note = o.text("note"),
    )

    private fun workout(o: JSONObject) = Workout(
        id = o.getString("id"), date = o.getString("date"), entries = o.objects("entries").map(::entry), startedAt = o.text("startedAt"),
        endedAt = o.text("endedAt"), durationMin = o.number("durationMin"),
        planId = o.text("planId"), day = o.text("dayKey")?.let(::day), deload = o.optBoolean("deload"),
        light = o.text("light")?.let { l -> LightKind.entries.first { it.wire == l } },
        form = o.optJSONObject("form")?.let { DailyForm(it.whole("sono"), it.whole("energia"), it.whole("dor"), it.whole("estresse")) },
        dayName = o.text("dayName"), autoFinished = o.optBoolean("autoFinished"), skipped = o.optJSONArray("skipped")?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty(),
    )

    private fun exercise(o: JSONObject) = PlanExercise(
        id = o.getString("id"), name = o.getString("name"), mode = mode(o), sets = o.getInt("sets"), reps = o.getInt("reps"), weight = o.getDouble("weight"),
        repMin = o.whole("repMin"), repMax = o.whole("repMax"), seconds = o.whole("seconds"), increment = o.number("increment"),
        perSide = o.optBoolean("perSide"), lockWeight = o.optBoolean("lockWeight"),
        finisher = o.optJSONObject("finisher")?.let { Finisher(technique(it.getString("technique")), it.getInt("sets")) },
        backoff = o.optJSONObject("backoff")?.let { Backoff(it.getDouble("percent"), it.whole("reps")) },
        toFailure = when (val f = o.opt("toFailure")) {
            true -> FailurePlan.Last
            "all" -> FailurePlan.All
            is JSONArray -> FailurePlan.Chosen(List(f.length()) { f.getInt(it) })
            else -> null
        },
        stack = o.numbers("stack"), warmupSets = o.whole("warmupSets") ?: 0, follows531 = o.optBoolean("wendler"),
        trainingMax = o.number("tm"), trainingMaxSince = o.text("tmSince"),
        optional = o.optBoolean("optional"), minutes = o.number("minutes") ?: 0.0, km = o.number("km") ?: 0.0, restSeconds = o.whole("restSeconds"), superset = o.text("superset"),
        supersetRest = o.whole("supersetRest"), sideRestSeconds = o.whole("sideRestSeconds"), repHold = o.whole("repHold"), tip = o.text("tip"),
        alternatives = o.objects("alternatives").map { Alternative(it.getString("name"), mode(it)) },
    )

    private fun plan(o: JSONObject): Plan {
        val days = o.getJSONObject("days")
        return Plan(o.getString("id"), days.fieldNames().associate { day(it) to days.getJSONObject(it).objects("exercises").map(::exercise) }, o.text("progression") == "linear",
            days.fieldNames().associate { day(it) to days.getJSONObject(it).getString("name") }, days.fieldNames().associate { day(it) to days.getJSONObject(it).getString("focus") },
            days.fieldNames().filter { days.getJSONObject(it).getBoolean("optional") }.map(::day).toSet(),
            o.optJSONObject("rotation")?.let { r -> Rotation(r.getJSONArray("order").let { a -> List(a.length()) { i -> a.getString(i).let { if (it == "rest") null else day(it) } } }, r.getInt("perWeek"), r.text("restartAt"), r.whole("startIndex")) })
    }

    private fun settings(o: JSONObject): TrainingSettings {
        fun bar(wire: String) = BarKind.entries.first { it.wire == wire }
        return TrainingSettings(
            source = o.getString("loadSource").let { s -> LoadSource.entries.first { it.wire == s } },
            steps = o.optJSONObject("exerciseSteps")?.let { s -> s.fieldNames().associateWith { s.getDouble(it) } }.orEmpty(),
            dumbbells = o.numbers("dumbbells"), newSets = o.whole("newExerciseSets") ?: 0, newReps = o.whole("newExerciseReps") ?: 0,
            autoWarmup = o.optBoolean("autoWarmup"), ramp = o.objects("warmupRamp").map { RampStep(it.getDouble("pct"), Math.round(it.getDouble("reps")).toInt()) },
            plates = o.numbers("plates"), barWeight = o.number("barWeight"),
            barWeights = o.optJSONObject("barWeights")?.let { b -> b.fieldNames().associate { bar(it) to b.getDouble(it) } }.orEmpty(),
            exerciseBars = o.optJSONObject("exerciseBars")?.let { b -> b.fieldNames().associateWith { bar(b.getString(it)) } }.orEmpty(),
            weekStart = o.text("weekStart")?.let { s -> WeekStart.entries.first { it.wire == s } } ?: WeekStart.MONDAY,
            deloadWeek = o.text("deloadWeek"), deloadEvery = o.whole("deloadEvery") ?: 0, deloadSuggest = o.optBoolean("deloadSuggest", true),
            restSeconds = o.whole("restSeconds") ?: 90, warmupRest = o.whole("warmupRest"),
        )
    }

    private fun weighIns(data: JSONObject) = data.objects("weighIns").map { WeighIn(it.getString("date"), it.getDouble("weight")) }

    private fun queries(json: JSONObject, data: TrainingData, volume: VolumeOptions): QueryData {
        val settings = json.getJSONObject("settings")
        val groups = json.getJSONObject("groups")
        return QueryData(
            data, groups.fieldNames().associateWith(groups::getString), weighIns(json), json.number("weightKg"),
            Sex.entries.firstOrNull { it.wire == json.text("sex") } ?: Sex.UNKNOWN,
            json.optJSONObject("weightGoal")?.let { WeightGoal(it.getDouble("startWeight"), it.getDouble("targetWeight")) }, volume,
            json.getJSONArray("checkins").let { a -> List(a.length()) { a.getString(it) } }.toSet(),
            settings.optJSONObject("weeklySetTargets")?.let { t -> t.fieldNames().associateWith { g -> t.getJSONObject(g).let { SetRange(it.getDouble("min"), it.getDouble("max")) } } }.orEmpty(),
            settings.getInt("restSeconds"),
        )
    }

    private fun <T> JSONObject.map(key: String, read: (JSONObject, String) -> T): Map<String, T> = optJSONObject(key)?.let { o -> o.fieldNames().associateWith { read(o, it) } }.orEmpty()

    private fun rewards(json: JSONObject, data: TrainingData): RewardData {
        val s = json.getJSONObject("rewards")
        val g = s.getJSONObject("gamification")
        val rpg = s.optJSONObject("rpg") ?: JSONObject()
        fun flags(key: String) = g.map(key) { _, k -> k }.keys
        return RewardData(
            data, json.getJSONObject("groups").let { o -> o.fieldNames().associateWith(o::getString) }, weighIns(json), json.number("weightKg"), birthdate = s.getString("birthdate"),
            activity = ActivityLevel.entries.firstOrNull { it.wire == s.text("activityLevel") } ?: ActivityLevel.SEDENTARY, chosenWaterMl = s.number("waterGoalMl"),
            goal = json.optJSONObject("weightGoal")?.let { WeightGoal(it.getDouble("startWeight"), it.getDouble("targetWeight")) }, goalMarks = s.map("checkpoints", JSONObject::getString).mapKeys { it.key.toInt() },
            checkins = s.map("checkins") { o, k -> o.getJSONObject(k).text("dayKey")?.let(::day) }, notes = s.map("dayNotes") { o, k -> o.getJSONObject(k).getString("reason") },
            moves = s.map("moves") { o, k -> o.getJSONObject(k).let { DayMove(it.getString("planId"), it.text("day")?.let(::day), it.text("from"), it.text("to")) } },
            extras = s.map("extraDays") { o, k -> o.getJSONObject(k).let { x -> DateExtra(x.getString("planId"), x.getJSONArray("days").let { a -> List(a.length()) { day(a.getString(it)) } }) } },
            activityDays = s.objects("activities").map { it.getString("date") }.toSet(), activitiesKeepStreak = json.getJSONObject("settings").optBoolean("activitiesKeepStreak"), water = s.map("water", JSONObject::getInt),
            game = Game(
                g.getInt("totalXP"), g.getInt("baseXP"), g.getInt("longestStreak"), g.map("checkinXP") { o, k -> o.getJSONObject(k).let { CheckinXp(it.getInt("amount"), it.getBoolean("full")) } },
                g.map("waterBonus", JSONObject::getInt), g.map("streakBonuses", JSONObject::getInt), g.map("challengeBonus", JSONObject::getInt), flags("freeMealRewards"), g.map("achievements", JSONObject::getString),
                flags("birthdayGreeted"), flags("nightCheckins"), flags("activatedPlans"), g.optBoolean("bigWeightJump"),
            ),
            rpg = RpgState(rpg.optBoolean("enabled"), rpg.objects("path").map { it.getString("classId") }, rpg.map("points", JSONObject::getInt), rpg.optJSONObject("celebrated")?.let { it.getString("classId") to it.getInt("level") }),
        )
    }

    /** As opções de volume escolhidas em Perfil. */
    private fun body(data: JSONObject): VolumeOptions {
        val settings = data.getJSONObject("settings")
        val weighIns = weighIns(data)
        val profile = data.number("weightKg")
        return VolumeOptions(settings.optBoolean("volumeWarmup"), if (settings.optBoolean("volumeBodyweight")) { date -> Metrics.bodyWeightAt(weighIns, profile, date) } else null)
    }
}
