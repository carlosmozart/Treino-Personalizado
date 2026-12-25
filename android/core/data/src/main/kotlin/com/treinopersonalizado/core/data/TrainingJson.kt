package com.treinopersonalizado.core.data

import com.treinopersonalizado.core.training.Cardio
import com.treinopersonalizado.core.training.DailyForm
import com.treinopersonalizado.core.training.Entry
import com.treinopersonalizado.core.training.Heart
import com.treinopersonalizado.core.training.LightKind
import com.treinopersonalizado.core.training.Metrics
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.SetKind
import com.treinopersonalizado.core.training.Technique
import com.treinopersonalizado.core.training.TrainingSet
import com.treinopersonalizado.core.training.VolumeOptions
import com.treinopersonalizado.core.training.WeekStart
import com.treinopersonalizado.core.training.Weekday
import com.treinopersonalizado.core.training.WeighIn
import com.treinopersonalizado.core.training.Workout
import org.json.JSONArray
import org.json.JSONObject

/** Os treinos como a página os grava, para o modelo do domínio. */
internal object TrainingJson {
    fun workout(o: JSONObject) = Workout(
        id = o.getString("id"), date = o.getString("date"), entries = o.objects("entries").map(::entry), startedAt = o.text("startedAt"),
        endedAt = o.text("endedAt"), durationMin = o.number("durationMin"),
        planId = o.text("planId"), day = o.text("dayKey")?.let(::day), deload = o.optBoolean("deload"),
        light = o.text("light")?.let { l -> LightKind.entries.first { it.wire == l } },
        form = o.optJSONObject("form")?.let { DailyForm(it.whole("sono"), it.whole("energia"), it.whole("dor"), it.whole("estresse")) },
        dayName = o.text("dayName"), autoFinished = o.optBoolean("autoFinished"), skipped = o.optJSONArray("skipped")?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty(),
        heart = o.optJSONObject("heart")?.let { Heart(it.getInt("avg"), it.getInt("max"), it.getInt("min"), it.getInt("n"), it.whole("watchMin"), it.text("origin")) }, heartOff = o.optBoolean("heartOff"),
    )

    private fun entry(o: JSONObject) = Entry(
        name = o.getString("name"), mode = mode(o), sets = o.objects("sets").map(::set), key = o.getString("key"), perSide = o.optBoolean("perSide"),
        aggregated = o.optBoolean("aggregated"), added = o.optBoolean("added"), slot = o.text("slot"), slotDay = o.text("slotDay")?.let(::day), slotPlan = o.text("slotPlan"),
        cardio = o.optJSONObject("cardio")?.let { Cardio(it.number("minutes") ?: 0.0, it.number("km") ?: 0.0, it.whole("level")) }, note = o.text("note"),
    )

    private fun set(o: JSONObject) = TrainingSet(
        reps = o.getInt("reps"), weight = o.getDouble("weight"), kind = if (o.getString("kind") == SetKind.WARMUP.wire) SetKind.WARMUP else SetKind.WORK,
        failure = o.optBoolean("failure"), amrap = o.optBoolean("amrap"), backoff = o.optBoolean("backoff"), technique = o.text("technique")?.let(::technique), rpe = o.number("rpe"), at = o.text("at"), note = o.text("note"),
    )

    fun day(wire: String) = Weekday.entries.first { it.wire == wire }
    fun mode(o: JSONObject) = o.getString("mode").let { m -> Mode.entries.first { it.wire == m } }
    fun technique(wire: String) = Technique.entries.first { it.wire == wire }
    fun weighIn(o: JSONObject) = WeighIn(o.getString("date"), o.getDouble("weight"))

    fun weekStart(settings: JSONObject) = settings.text("weekStart")?.let { s -> WeekStart.entries.first { it.wire == s } } ?: WeekStart.MONDAY

    /** As opções de volume escolhidas em Perfil. */
    fun volume(settings: JSONObject, weighIns: List<WeighIn>, profileKg: Double?) =
        VolumeOptions(settings.optBoolean("volumeWarmup"), if (settings.optBoolean("volumeBodyweight")) { date -> Metrics.bodyWeightAt(weighIns, profileKg, date) } else null)
}

internal fun JSONObject.objects(key: String): List<JSONObject> = optJSONArray(key)?.let { a: JSONArray -> List(a.length()) { a.getJSONObject(it) } }.orEmpty()
internal fun JSONObject.text(key: String): String? = if (isNull(key)) null else getString(key)
internal fun JSONObject.number(key: String): Double? = if (isNull(key)) null else getDouble(key)
internal fun JSONObject.whole(key: String): Int? = if (isNull(key)) null else getInt(key)
