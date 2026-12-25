package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.Cardio
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Entry
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.SetKind
import com.treinopersonalizado.core.training.Technique
import com.treinopersonalizado.core.training.TrainingSet
import com.treinopersonalizado.core.training.Workout
import java.text.Normalizer
import java.util.Locale
import java.util.TimeZone

/** Os nomes que o app conhece. `english`: pela chave de [AppImport.englishKey]; `library`: pela chave de [ExerciseName]. */
class KnownNames(val english: Map<String, String>, val library: Map<String, String>, private val cardio: Set<String>) {
    fun isCardio(name: String) = ExerciseName.key(name) in cardio
}

/** Um nome do arquivo, o que virou aqui e em quantos treinos aparece. */
data class ImportedName(val source: String, val name: String, val matched: Boolean, val count: Int)
/** `skipped`: linhas sem data ou sem exercício. */
data class ImportPreview(val app: String, val workouts: List<Workout>, val names: List<ImportedName>, val skipped: Int)

/** O histórico que o Strong e o Hevy exportam: um CSV com uma linha por série. */
class AppImport(private val known: KnownNames, private val zone: TimeZone) {
    private class Row(
        val at: Long, val title: String, val exercise: String, val set: TrainingSet, val km: Double, val seconds: Double, val end: Long? = null, val minutes: Int? = null,
    )

    /** `pounds`: as cargas do Strong estão em libras (o arquivo não diz). Nulo se não é de nenhum dos dois. */
    fun read(text: String, pounds: Boolean): ImportPreview? {
        val rows = Csv.parse(text)
        val header = rows.firstOrNull()?.map { it.clean().lowercase(Locale.ROOT) } ?: return null
        val hevy = "exercise_title" in header && "start_time" in header
        if (!hevy && !("exercise name" in header && "set order" in header)) return null
        val lines = rows.drop(1).map { cells ->
            val cell = { names: List<String> -> names.map(header::indexOf).firstOrNull { it >= 0 }?.let(cells::getOrNull).orEmpty() }
            if (hevy) hevy(header, cell) else strong(cell, pounds)
        }
        val data = lines.filterNotNull()
        val names = LinkedHashMap<String, ImportedName>()
        val ids = HashSet<String>()
        val workouts = data.groupBy { it.at to it.title }.values.map { workout(if (hevy) "hevy" else "strong", it, names, ids) }
        return ImportPreview(
            if (hevy) "hevy" else "strong", workouts.sortedBy { it.startedAt }, names.values.sortedWith(compareBy<ImportedName> { it.matched }.thenByDescending { it.count }), lines.size - data.size,
        )
    }

    private fun strong(cell: (List<String>) -> String, pounds: Boolean): Row? {
        fun get(name: String) = cell(listOf(name))
        val at = whenOf(get("date"))
        val exercise = get("exercise name").clean()
        val order = get("set order").clean().uppercase(Locale.ROOT)
        // linhas de "Rest Timer" e afins não são séries
        if (at == null || exercise.isEmpty() || "REST" in order) return null
        val weight = loose(get("weight")) * (if (pounds) LB else 1.0)
        return Row(at, get("workout name").clean(), exercise, set(cell, weight, order == "W", order == "D", order == "F"), loose(get("distance")), loose(get("seconds")), minutes = minutesOf(get("duration")))
    }

    private fun hevy(header: List<String>, cell: (List<String>) -> String): Row? {
        fun get(vararg names: String) = cell(names.toList())
        val at = whenOf(get("start_time"))
        val exercise = get("exercise_title").clean()
        if (at == null || exercise.isEmpty()) return null
        val type = get("set_type").clean().lowercase(Locale.ROOT)
        val weight = if ("weight_kg" in header || "weight" in header) loose(get("weight_kg", "weight")) else loose(get("weight_lbs")) * LB
        val km = if ("distance_km" in header || "distance" in header) loose(get("distance_km", "distance")) else loose(get("distance_miles")) * MILE
        return Row(at, get("title").clean(), exercise, set(cell, weight, type == "warmup", type == "dropset", type == "failure"), km, loose(get("duration_seconds", "duration")), end = whenOf(get("end_time")))
    }

    private fun set(cell: (List<String>) -> String, weight: Double, warmup: Boolean, drop: Boolean, failure: Boolean) = TrainingSet(
        Math.round(loose(cell(listOf("reps")))).toInt(), Math.round(weight / 0.25) * 0.25, if (warmup) SetKind.WARMUP else SetKind.WORK, failure = failure,
        technique = Technique.DROP.takeIf { drop }, rpe = loose(cell(listOf("rpe"))).takeIf { it >= 6 },
    )

    private fun workout(app: String, rows: List<Row>, names: MutableMap<String, ImportedName>, ids: MutableSet<String>): Workout {
        val first = rows.first()
        val entries = rows.groupBy { it.exercise }.map { (source, sets) ->
            val clean = known.english[englishKey(source)] ?: known.library[ExerciseName.key(source)]
            val name = clean ?: source
            names[source] = ImportedName(source, name, clean != null, (names[source]?.count ?: 0) + 1)
            // cardio: o da biblioteca ou o que tem distância; só tempo (prancha) é exercício por tempo
            if (known.isCardio(name) || sets.all { it.set.weight == 0.0 && it.set.reps == 0 && it.km > 0 }) {
                val minutes = Math.round(sets.sumOf { it.seconds } / 60).coerceAtLeast(1)
                return@map Entry(name, Mode.CARDIO, emptyList(), cardio = Cardio(minutes.toDouble(), Math.round(sets.sumOf { it.km } * 100) / 100.0))
            }
            val timed = sets.all { it.set.reps == 0 && it.seconds > 0 }
            Entry(name, if (timed) Mode.TIME else Mode.REPS, sets.map { if (timed) it.set.copy(reps = Math.round(it.seconds).toInt()) else it.set })
        }
        val minutes = first.minutes ?: first.end?.let { Math.round((it - first.at) / 60_000.0).toInt().coerceAtLeast(1) }
        val startedAt = Dates.iso(first.at)
        // o mesmo id a cada importação, para não duplicar; dois treinos no mesmo minuto não podem repeti-lo
        val base = "imp-$app-${startedAt.take(16).replace(':', '-').replace('T', '-')}-${ExerciseName.key(first.title.ifEmpty { "treino" }).replace(' ', '-').take(24)}"
        val id = (generateSequence(2) { it + 1 }.map { "$base-$it" }).let { others -> (sequenceOf(base) + others).first(ids::add) }
        return Workout(
            id, Dates.keyAt(first.at, zone), entries, startedAt = startedAt, endedAt = minutes?.takeIf { it != 0 }?.let { Dates.iso(first.at + it * 60_000L) },
            durationMin = minutes?.takeIf { it != 0 }?.toDouble(), dayName = first.title.ifEmpty { null }, source = "import", importedFrom = app,
        )
    }

    // ---------- datas ----------

    /** Os formatos de data dos dois aplicativos, em hora local. Uma data que não existe não vira outra: é recusada. */
    fun whenOf(text: String): Long? {
        val s = text.clean()
        iso.find(s)?.destructured?.let { (y, m, d, h, min, sec) -> return at(y, m.toInt(), d, h, min, sec) }
        dayFirst.find(s)?.destructured?.let { (d, name, y, h, min, half) -> months[name.lowercase(Locale.ROOT)]?.let { return at(y, it, d, h, min, half = half) } }
        monthFirst.find(s)?.destructured?.let { (name, d, y, h, min, half) -> months[name.lowercase(Locale.ROOT)]?.let { return at(y, it, d, h, min, half = half) } }
        return slashed.find(s)?.destructured?.let { (d, m, y, h, min) -> at(y, m.toInt(), d, h, min) }
    }

    private fun at(year: String, month: Int, day: String, hour: String, minute: String, second: String = "", half: String = ""): Long? {
        val key = "$year-${month.toString().padStart(2, '0')}-${day.padStart(2, '0')}"
        var h = hour.ifEmpty { "12" }.toInt()
        if (half.startsWith("p", ignoreCase = true) && h < 12) h += 12
        if (half.startsWith("a", ignoreCase = true) && h == 12) h = 0
        val seconds = h * 3600 + minute.ifEmpty { "0" }.toInt() * 60 + second.ifEmpty { "0" }.toInt()
        return if (year >= "0100" && Dates.exists(key) && seconds < 86_400) Dates.at(key, h, zone, minute.ifEmpty { "0" }.toInt()) + second.ifEmpty { "0" }.toInt() * 1000L else null
    }

    companion object {
        private const val LB = 0.45359237
        private const val MILE = 1.609344
        private const val D2 = "([0-9]{1,2})"
        private const val CLOCK = "(?:$D2:([0-9]{2})$SPACE*([ap]\\.?m\\.?)?)?"
        private val iso = Regex("^([0-9]{4})-$D2-$D2(?:[ T]$D2:([0-9]{2})(?::([0-9]{2}))?)?")
        private val dayFirst = Regex("^$D2$SPACE+([a-zç]{3})[a-zç.]*$SPACE+([0-9]{4}),?$SPACE*$CLOCK", RegexOption.IGNORE_CASE)
        private val monthFirst = Regex("^([a-z]{3})[a-z.]*$SPACE+$D2,?$SPACE+([0-9]{4}),?$SPACE*$CLOCK", RegexOption.IGNORE_CASE)
        private val slashed = Regex("^$D2/$D2/([0-9]{4})(?:$SPACE+$D2:([0-9]{2}))?")
        private val months = "jan feb,fev mar apr,abr may,mai jun jul aug,ago sep,set oct,out nov dec,dez".split(" ").flatMapIndexed { i, names -> names.split(",").map { it to i + 1 } }.toMap()
        private val seconds = Regex("[0-9]+(?:\\.[0-9]+)?")
        private val parts = listOf("h" to 60.0, "m" to 1.0, "s" to 1 / 60.0).map { (unit, minutes) -> Regex("([0-9]+)$SPACE*$unit") to minutes }
        private val accents = Regex("[\\u0300-\\u036F]")
        private val joiners = Regex("[-_/]+")

        /** "1h 5m", "45m", "50 min" ou "3900" (segundos). */
        fun minutesOf(text: String): Int? {
            val s = text.clean().lowercase(Locale.ROOT)
            if (seconds.matches(s)) return Math.round(s.toDouble() / 60).toInt()
            val found = parts.mapNotNull { (unit, minutes) -> unit.find(s)?.let { it.groupValues[1].toDouble() * minutes } }
            return if (found.isEmpty()) null else Math.round(found.sum()).toInt()
        }

        /** "Bench Press - Close Grip (Barbell)" → "bench press close grip (barbell)". */
        fun englishKey(name: String): String = ExerciseName.squeeze(Normalizer.normalize(name, Normalizer.Form.NFD).replace(accents, "").lowercase(Locale.ROOT).replace(joiners, " ")).replace("( ", "(").replace(" )", ")")
    }
}
