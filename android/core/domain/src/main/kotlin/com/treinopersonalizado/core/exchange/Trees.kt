package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.training.Alternative
import com.treinopersonalizado.core.training.Backoff
import com.treinopersonalizado.core.training.Cardio
import com.treinopersonalizado.core.training.DailyForm
import com.treinopersonalizado.core.training.Entry
import com.treinopersonalizado.core.training.FailurePlan
import com.treinopersonalizado.core.training.Finisher
import com.treinopersonalizado.core.training.Heart
import com.treinopersonalizado.core.training.LightKind
import com.treinopersonalizado.core.training.Plan
import com.treinopersonalizado.core.training.PlanDay
import com.treinopersonalizado.core.training.PlanExercise
import com.treinopersonalizado.core.training.Rotation
import com.treinopersonalizado.core.training.SetKind
import com.treinopersonalizado.core.training.Technique
import com.treinopersonalizado.core.training.TrainingSet
import com.treinopersonalizado.core.training.Weekday
import com.treinopersonalizado.core.training.Workout

/** Planos e treinos no formato em que o app os grava. */
object Trees {
    fun of(p: Plan): Tree = treeOf(
        "id" to p.id, "name" to p.name, "description" to p.description, "trainingTime" to p.trainingTime, "createdAt" to p.createdAt, "updatedAt" to p.updatedAt,
        "days" to Weekday.entries.associate { k ->
            val d = p.day(k)
            k.wire to treeOf("name" to d.name, "focus" to d.focus, "optional" to d.optional, "exercises" to d.exercises.map(::of), "note" to d.note, "second" to d.second?.wire)
        },
        "progression" to "linear".takeIf { p.linear },
        "rotation" to p.rotation?.let { r -> treeOf("order" to r.order.map { it?.wire ?: REST }, "perWeek" to r.perWeek, "restartAt" to r.restartAt, "startIndex" to r.startIndex) },
    )

    fun of(e: PlanExercise): Tree = treeOf(
        "id" to e.id, "name" to e.name, "mode" to e.mode.wire, "sets" to e.sets, "reps" to e.reps, "weight" to e.weight, "minutes" to e.minutes, "km" to e.km, "optional" to e.optional,
        "alternatives" to e.alternatives.map { mapOf("name" to it.name, "mode" to it.mode.wire) }, "seconds" to e.seconds, "restSeconds" to e.restSeconds, "repMin" to e.repMin, "repMax" to e.repMax,
        "increment" to e.increment, "superset" to e.superset, "supersetRest" to e.supersetRest,
        "toFailure" to when (val f = e.toFailure) {
            null -> null
            FailurePlan.Last -> true
            FailurePlan.All -> "all"
            is FailurePlan.Chosen -> f.positions
        },
        "backoff" to e.backoff?.let { treeOf("percent" to it.percent, "reps" to it.reps) }, "repHold" to e.repHold, "perSide" to yes(e.perSide), "sideRestSeconds" to e.sideRestSeconds,
        "warmupSets" to e.warmupSets.takeIf { it > 0 }, "finisher" to e.finisher?.let { mapOf("technique" to it.technique.wire, "sets" to it.sets) }, "wendler" to yes(e.follows531),
        "tm" to e.trainingMax, "tmSince" to e.trainingMaxSince, "lockWeight" to yes(e.lockWeight), "tip" to e.tip, "stack" to e.stack,
    )

    fun of(w: Workout): Tree = treeOf(
        "id" to w.id, "date" to w.date, "startedAt" to w.startedAt, "endedAt" to w.endedAt, "durationMin" to w.durationMin, "planId" to w.planId, "dayKey" to w.day?.wire, "dayName" to w.dayName,
        "source" to w.source, "importedFrom" to w.importedFrom, "deload" to yes(w.deload), "light" to w.light?.wire, "skipped" to w.skipped.ifEmpty { null }, "autoFinished" to yes(w.autoFinished),
        "heart" to w.heart?.let(::of), "heartOff" to yes(w.heartOff),
        "form" to w.form?.let { treeOf("sono" to it.sleep, "energia" to it.energy, "dor" to it.soreness, "estresse" to it.stress) },
        "entries" to w.entries.map { e ->
            treeOf(
                "key" to e.key, "name" to e.name, "mode" to e.mode.wire, "sets" to e.sets.map(::of), "cardio" to e.cardio?.let { c -> treeOf("minutes" to c.minutes, "km" to c.km.takeIf { it != 0.0 }, "level" to c.level) },
                "note" to e.note, "perSide" to yes(e.perSide), "aggregated" to yes(e.aggregated), "added" to yes(e.added), "slot" to e.slot, "slotDay" to e.slotDay?.wire, "slotPlan" to e.slotPlan,
            )
        },
    )

    fun of(h: Heart): Tree = treeOf("avg" to h.avg, "max" to h.max, "min" to h.min, "n" to h.count, "watchMin" to h.watchMin, "origin" to h.origin)

    private fun of(s: TrainingSet): Tree = treeOf(
        "reps" to s.reps, "weight" to s.weight, "kind" to s.kind.wire, "technique" to s.technique?.wire, "failure" to yes(s.failure), "amrap" to yes(s.amrap), "backoff" to yes(s.backoff),
        "rpe" to s.rpe, "note" to s.note, "at" to s.at,
    )

    /** Um treino que já passou pela conferência do backup. */
    fun workout(t: Tree) = Workout(
        id = t["id"] as String, date = t["date"] as String, startedAt = t["startedAt"] as String?, endedAt = t["endedAt"] as String?, durationMin = t.real("durationMin"),
        planId = t["planId"] as String?, day = weekday(t["dayKey"]), dayName = t["dayName"] as String?, source = t["source"] as String?, importedFrom = t["importedFrom"] as String?,
        deload = t["deload"] == true, light = LightKind.entries.find { it.wire == t["light"] }, skipped = (t["skipped"] as List<*>?).orEmpty().map { it as String }, autoFinished = t["autoFinished"] == true,
        heart = tree(t["heart"])?.let { h -> Heart(h.int("avg")!!, h.int("max")!!, h.int("min")!!, h.int("n")!!, h.int("watchMin"), h["origin"] as String?) }, heartOff = t["heartOff"] == true,
        form = tree(t["form"])?.let { DailyForm(it.int("sono"), it.int("energia"), it.int("dor"), it.int("estresse")) },
        entries = t.trees("entries").map { e ->
            Entry(
                name = e["name"] as String, mode = modeOf(e["mode"])!!, key = e["key"] as String, perSide = e["perSide"] == true, aggregated = e["aggregated"] == true, added = e["added"] == true,
                slot = e["slot"] as String?, slotDay = weekday(e["slotDay"]), slotPlan = e["slotPlan"] as String?, note = e["note"] as String?,
                cardio = tree(e["cardio"])?.let { Cardio(it.real("minutes") ?: 0.0, it.real("km") ?: 0.0, it.real("level")?.toInt()) },
                sets = e.trees("sets").map { s ->
                    TrainingSet(
                        reps = s.real("reps")!!.toInt(), weight = s.real("weight")!!, kind = SetKind.entries.first { it.wire == s["kind"] }, failure = s["failure"] == true, amrap = s["amrap"] == true,
                        backoff = s["backoff"] == true, technique = Technique.entries.find { it.wire == s["technique"] }, rpe = s.real("rpe"), at = s["at"] as String?, note = s["note"] as String?,
                    )
                },
            )
        },
    )

    /** Um plano que já passou pela conferência do backup. */
    fun plan(t: Tree): Plan {
        val source = tree(t["days"])!!
        val empty = Plan(
            t["id"] as String, emptyMap(), linear = t["progression"] == "linear", name = t["name"] as String, description = t["description"] as String? ?: "", trainingTime = t["trainingTime"] as String? ?: "",
            createdAt = t["createdAt"] as String? ?: "", updatedAt = t["updatedAt"] as String? ?: "",
            rotation = tree(t["rotation"])?.let { r -> Rotation((r["order"] as List<*>).map(::weekday), r.int("perWeek")!!, r["restartAt"] as String?, r.int("startIndex")) },
        )
        return Weekday.entries.fold(empty) { plan, k ->
            val d = tree(source[k.wire])!!
            plan.with(k, PlanDay(d["name"] as String, d["focus"] as String? ?: "", d["optional"] == true, d.trees("exercises").map(::exercise), d["note"] as String?, weekday(d["second"])))
        }
    }

    private fun exercise(e: Tree) = PlanExercise(
        id = e["id"] as String, name = e["name"] as String, sets = e.int("sets")!!, reps = e.int("reps")!!, weight = e.real("weight")!!, mode = modeOf(e["mode"])!!, repMin = e.int("repMin"), repMax = e.int("repMax"),
        seconds = e.int("seconds"), increment = e.real("increment"), perSide = e["perSide"] == true, lockWeight = e["lockWeight"] == true,
        finisher = tree(e["finisher"])?.let { f -> Finisher(Technique.entries.first { it.wire == f["technique"] }, f.int("sets")!!) }, backoff = tree(e["backoff"])?.let { Backoff(it.real("percent")!!, it.int("reps")) },
        toFailure = when (val f = e["toFailure"]) {
            true -> FailurePlan.Last
            "all" -> FailurePlan.All
            is List<*> -> FailurePlan.Chosen(f.map { (it as Number).toInt() })
            else -> null
        },
        stack = (e["stack"] as List<*>?)?.map { (it as Number).toDouble() }, warmupSets = e.int("warmupSets") ?: 0, follows531 = e["wendler"] == true, trainingMax = e.real("tm"), trainingMaxSince = e["tmSince"] as String?,
        optional = e["optional"] == true, minutes = e.real("minutes") ?: 0.0, km = e.real("km") ?: 0.0, restSeconds = e.int("restSeconds"), superset = e["superset"] as String?, supersetRest = e.int("supersetRest"),
        sideRestSeconds = e.int("sideRestSeconds"), repHold = e.int("repHold"), tip = e["tip"] as String?,
        alternatives = e["alternatives"]?.let { e.trees("alternatives") }.orEmpty().map { Alternative(it["name"] as String, modeOf(it["mode"])!!) },
    )

    internal const val REST = "rest"
    private fun yes(b: Boolean) = true.takeIf { b }
    private fun Tree.int(key: String) = real(key)?.toInt()
}
