package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.records.BadInput
import com.treinopersonalizado.core.records.ExerciseName
import org.json.JSONArray
import org.json.JSONObject

private const val TIME = "time"

private fun movement(key: String, name: String) = MovementRow(ExerciseName.movementId(key), key, name, ExerciseName.assisted(key))

/** Um plano nas suas tabelas. */
internal class PlanRows(
    val plan: PlanRow, val days: List<PlanDayRow>, val exercises: List<PlanExerciseRow>, val alternatives: List<PlanAlternativeRow>, val movements: List<MovementRow>
)

internal fun planRows(id: String, position: Int, json: JSONObject): PlanRows {
    val days = json.opt("days") as? JSONObject ?: throw BadInput("plano sem dias")
    val dayRows = mutableListOf<PlanDayRow>()
    val exercises = mutableListOf<PlanExerciseRow>()
    val alternatives = mutableListOf<PlanAlternativeRow>()
    val movements = mutableListOf<MovementRow>()
    fun movementOf(name: String) = movement(ExerciseName.key(name), name).also(movements::add).id

    for ((dayPosition, dayKey) in days.keys().asSequence().toList().withIndex()) {
        val day = days.opt(dayKey) as? JSONObject ?: throw BadInput("dia do plano fora do formato")
        val list = day.needObjects("exercises")
        val rest = Rest(day).apply { remove("exercises") }
        dayRows += PlanDayRow(id, dayKey, dayPosition, rest.text("name"), rest.text("focus"), rest.flag("optional"), rest.text("note"), rest.text("second"), rest.extra())
        for ((n, exercise) in list.withIndex()) {
            val rowId = "$id/$dayKey/$n"
            val e = Rest(exercise)
            val name = e.text("name") ?: throw BadInput("exercício do plano sem nome")
            e.objects("alternatives")?.forEachIndexed { at, alternative ->
                val a = Rest(alternative)
                val other = a.text("name") ?: throw BadInput("alternativa sem nome")
                alternatives += PlanAlternativeRow(rowId, at, movementOf(other), other, a.text("mode"), a.extra())
            }
            exercises += PlanExerciseRow(
                rowId, id, dayKey, n, e.text("id"), movementOf(name), name, e.text("mode"), e.whole("sets"), e.whole("reps"), e.whole("repMin"),
                e.whole("repMax"), e.whole("seconds"), e.whole("restSeconds"), e.grams("weight"), e.grams("increment"), e.grams("tm"),
                e.text("tmSince"), e.text("superset"), e.text("tip"), e.flag("optional"), e.extra()
            )
        }
    }
    val p = Rest(json).apply { remove("days"); if (json.opt("id") == id) remove("id") }
    val row = PlanRow(id, position, p.text("name"), p.text("description"), p.text("trainingTime"), p.text("createdAt"), p.text("updatedAt"), p.text("progression"), p.extra())
    // id diferente da chave não acontece no app: fica em `extra`, que vence na volta
    return PlanRows(row, dayRows, exercises, alternatives, movements)
}

internal fun planJson(row: PlanRow, days: List<PlanDayRow>, exercises: List<PlanExerciseRow>, alternatives: List<PlanAlternativeRow>): JSONObject {
    val others = alternatives.groupBy { it.planExerciseId }
    val byDay = exercises.groupBy { it.dayKey }
    val all = JSONObject()
    for (d in days) {
        val list = JSONArray()
        for (e in byDay[d.dayKey].orEmpty()) {
            val o = Whole(e.extra).put("id", e.exerciseId).put("name", e.name).put("mode", e.mode).put("sets", e.sets).put("reps", e.reps)
                .put("repMin", e.repMin).put("repMax", e.repMax).put("seconds", e.seconds).put("restSeconds", e.restSeconds)
                .grams("weight", e.weightG).grams("increment", e.incrementG).grams("tm", e.tmG).put("tmSince", e.tmSince)
                .put("superset", e.superset).put("tip", e.tip).put("optional", e.optional)
            others[e.id]?.let { rows -> o.put("alternatives", JSONArray(rows.map { Whole(it.extra).put("name", it.name).put("mode", it.mode).json })) }
            list.put(o.json)
        }
        all.put(d.dayKey, Whole(d.extra).put("name", d.name).put("focus", d.focus).put("optional", d.optional).put("note", d.note).put("second", d.secondDay).put("exercises", list).json)
    }
    return Whole(row.extra).put("id", row.id).put("name", row.name).put("description", row.description).put("trainingTime", row.trainingTime)
        .put("createdAt", row.createdAt).put("updatedAt", row.updatedAt).put("progression", row.progression).put("days", all).json
}

/** Um treino nas suas tabelas. */
internal class WorkoutRows(val workout: WorkoutRow, val exercises: List<WorkoutExerciseRow>, val sets: List<WorkoutSetRow>, val movements: List<MovementRow>)

internal fun workoutRows(id: String, position: Int, json: JSONObject): WorkoutRows {
    val exercises = mutableListOf<WorkoutExerciseRow>()
    val sets = mutableListOf<WorkoutSetRow>()
    val movements = mutableListOf<MovementRow>()
    for ((n, entry) in json.needObjects("entries").withIndex()) {
        val rowId = "$id/$n"
        val key = entry.need("key")
        val name = entry.need("name")
        val mode = entry.need("mode")
        for ((at, set) in entry.needObjects("sets").withIndex()) {
            val s = Rest(set)
            val count = s.whole("reps")
            sets += WorkoutSetRow(
                rowId, at, count.takeIf { mode != TIME }, count.takeIf { mode == TIME }, s.grams("weight"), s.text("kind"), s.flag("failure"),
                s.flag("amrap"), s.flag("backoff"), s.text("technique"), s.number("rpe"), s.text("note"), s.text("at"), s.extra()
            )
        }
        val e = Rest(entry).apply { for (k in listOf("key", "name", "mode", "sets")) remove(k) }
        // o cardio vai para as colunas só se couber inteiro nelas
        val cardio = (entry.opt("cardio") as? JSONObject)?.let(::Rest)
        val minutes = cardio?.number("minutes")
        val km = cardio?.number("km")
        val level = cardio?.number("level")
        val fits = minutes != null && cardio.extra() == null
        if (fits) e.remove("cardio")
        movements += movement(key, name)
        exercises += WorkoutExerciseRow(
            rowId, id, n, ExerciseName.movementId(key), key, name, mode, e.text("slot"), e.text("slotDay"), e.text("slotPlan"), e.flag("added"),
            e.flag("aggregated"), e.flag("perSide"), e.text("note"), minutes.takeIf { fits }, km.takeIf { fits }, level.takeIf { fits }, e.extra()
        )
    }
    val w = Rest(json).apply { remove("entries"); remove("id"); remove("date") }
    val row = WorkoutRow(
        id, json.need("id"), position, json.need("date"), w.text("startedAt"), w.text("endedAt"), w.number("durationMin"), w.text("planId"), w.text("dayKey"),
        w.text("dayName"), w.text("source"), w.text("importedFrom"), w.flag("deload"), w.text("light"), w.flag("autoFinished"), w.flag("heartOff"), w.extra()
    )
    return WorkoutRows(row, exercises, sets, movements)
}

internal fun setJson(mode: String, s: WorkoutSetRow): JSONObject =
    Whole(s.extra).put("reps", if (mode == TIME) s.seconds else s.reps).grams("weight", s.weightG).put("kind", s.kind).put("failure", s.failure)
        .put("amrap", s.amrap).put("backoff", s.backoff).put("technique", s.technique).put("rpe", s.rpe).put("note", s.note).put("at", s.at).json

internal fun workoutJson(w: WorkoutRow, exercises: List<WorkoutExerciseRow>, sets: Map<String, List<WorkoutSetRow>>): JSONObject {
    val entries = JSONArray()
    for (e in exercises) {
        val cardio = e.cardioMinutes?.let { Whole(null).put("minutes", it).put("km", e.cardioKm).put("level", e.cardioLevel).json }
        entries.put(
            Whole(e.extra).put("key", e.exerciseKey).put("name", e.name).put("mode", e.mode).put("sets", JSONArray(sets[e.id].orEmpty().map { setJson(e.mode, it) }))
                .put("cardio", cardio).put("note", e.note).put("aggregated", e.aggregated).put("perSide", e.perSide).put("added", e.added)
                .put("slot", e.slot).put("slotDay", e.slotDay).put("slotPlan", e.slotPlan).json
        )
    }
    return Whole(w.extra).put("id", w.workoutId).put("date", w.date).put("startedAt", w.startedAt).put("endedAt", w.endedAt).put("durationMin", w.durationMin)
        .put("planId", w.planId).put("dayKey", w.dayKey).put("dayName", w.dayName).put("source", w.source).put("importedFrom", w.importedFrom)
        .put("deload", w.deload).put("light", w.light).put("autoFinished", w.autoFinished).put("heartOff", w.heartOff).put("entries", entries).json
}
