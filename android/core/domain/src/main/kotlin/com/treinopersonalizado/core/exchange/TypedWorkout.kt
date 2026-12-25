package com.treinopersonalizado.core.exchange

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.Cardio
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Entry
import com.treinopersonalizado.core.training.Mode
import com.treinopersonalizado.core.training.SetKind
import com.treinopersonalizado.core.training.TrainingSet
import com.treinopersonalizado.core.training.Workout
import com.treinopersonalizado.core.training.comma
import com.treinopersonalizado.core.training.roundKg
import java.util.Locale
import java.util.TimeZone

/** `typed`: o nome como foi digitado. Sem `entry`, a linha não foi entendida e `problem` diz o que falta. */
data class TypedLine(val text: String, val typed: String, val entry: Entry? = null, /** O nome é um dos conhecidos; senão, é um exercício novo. */ val matched: Boolean = false, val problem: String? = null)

/** Um treino passado escrito à mão, um exercício por linha: "Supino reto 3x10 60" (typed-workout.ts). */
class TypedWorkouts(private val pool: NamePool, private val zone: TimeZone, private val isCardio: (String) -> Boolean) {
    fun read(text: String): List<TypedLine> = text.split(lines).mapNotNull(::line)

    /** Linha vazia ou de comentário (#) não conta. */
    fun line(text: String): TypedLine? {
        val line = text.clean()
        if (line.isEmpty() || line.startsWith("#")) return null
        val p = Pieces(line)
        fun fail(why: String) = TypedLine(line, p.name, problem = why)
        if (p.name.isEmpty()) return fail("Falta o nome do exercício.")
        val known = NameSearch.resolve(p.name, pool)
        val name = known ?: p.name.let { it.take(1).uppercase(Locale.ROOT) + it.drop(1) }
        fun done(entry: Entry) = TypedLine(line, p.name, entry, known != null)

        if (isCardio(name) || p.reps == null && p.km != null) {
            val minutes = Math.round(p.minutes ?: p.seconds?.takeIf { it > 0 }?.let { it / 60 } ?: p.loose.firstOrNull() ?: 0.0)
            if (minutes <= 0) return fail("Faltam os minutos (ex.: 30min).")
            if (minutes > 600 || (p.km ?: 0.0) > 300) return fail(ODD)
            return done(Entry(name, Mode.CARDIO, emptyList(), cardio = Cardio(minutes.toDouble(), roundKg(p.km ?: 0.0))))
        }

        // "Prancha 60s" ou "Prancha 1min": uma série por tempo
        val time = if (p.reps != null || (p.seconds ?: 0.0) <= 0 && (p.minutes ?: 0.0) <= 0) null else p.seconds ?: Math.round(p.minutes!! * 60).toDouble()
        val reps = p.reps ?: listOf(time ?: return fail("Faltam as séries e as repetições (ex.: 3x10)."))
        val timed = p.timed || time != null
        // "3x8-12" é uma faixa: o app não sabe quantas saíram em cada série, e adivinhar estragaria o histórico
        if (p.sets != null && reps.size > 1 && reps.size.toDouble() != p.sets) return fail("Diga as repetições de cada série (ex.: 3x12-10-8).")
        val count = (p.sets ?: reps.size.toDouble()).takeIf { it in 1.0..20.0 }?.toInt() ?: return fail(ODD)
        // o último valor se repete até a última série
        fun List<Double>.each(i: Int) = this[i.coerceAtMost(lastIndex)]
        val weights = p.weights?.takeIf { !p.bodyweight } ?: listOf(0.0)
        val sets = List(count) { reps.each(it) to weights.each(it) }
        if (sets.any { (r, w) -> r < 1 || r > (if (timed) 3600 else 100) || w > 600 }) return fail(ODD)
        val kind = if (p.warmup) SetKind.WARMUP else SetKind.WORK
        return done(Entry(name, if (timed) Mode.TIME else Mode.REPS, sets.map { (r, w) -> TrainingSet(r.toInt(), Math.round(w * 4) / 4.0, kind) }, perSide = p.perSide))
    }

    /** O treino das linhas entendidas; o mesmo exercício em duas linhas vira um só, com o aquecimento na frente. */
    fun workout(lines: List<TypedLine>, id: String, date: String, hour: Int, minute: Int, minutes: Double, title: String?): Workout? {
        val entries = mutableListOf<Entry>()
        for (e in lines.mapNotNull { it.entry }) {
            val at = if (e.mode == Mode.CARDIO) -1 else entries.indexOfFirst { it.key == e.key && it.mode == e.mode }
            if (at < 0) entries += e else entries[at] = entries[at].let { it.copy(sets = (it.sets + e.sets).sortedBy { s -> s.kind != SetKind.WARMUP }) }
        }
        if (entries.isEmpty()) return null
        val start = Dates.at(date, hour, zone, minute)
        val length = Math.round(minutes).coerceIn(1, 300)
        return Workout(id, date, entries, Dates.iso(start), Dates.iso(start + length * 60_000), durationMin = length.toDouble(), dayName = title?.clean()?.ifEmpty { null }, source = "app")
    }

    /** Os números conhecidos saem da linha um a um; o que sobra é o nome. */
    private class Pieces(line: String) {
        var sets: Double? = null
        var reps: List<Double>? = null
        /** As repetições são segundos. */
        var timed = false
        var weights: List<Double>? = null
        var minutes: Double? = null
        var seconds: Double? = null
        var km: Double? = null
        /** Números sem unidade que não deu para entender. */
        val loose = mutableListOf<Double>()
        var bodyweight = false
        var warmup = false
        var perSide = false
        private var rest = " $line "

        private fun take(pattern: Regex, found: (List<String>) -> Unit) { rest = pattern.replace(rest) { m -> found(m.groupValues); " " } }

        init {
            take(warmupWord) { warmup = true }
            take(sideWord) { perSide = true }
            take(bodyWord) { bodyweight = true }
            take(setsRepsLoad) { (_, s, r, w) -> sets = number(s); reps = listOf(number(r)); weights = listOf(number(w)) }
            take(setsOf) { (_, s, r) -> sets = sets ?: number(s); reps = reps ?: numbers(r) }
            take(setsReps) { (_, s, r, unit) ->
                if (sets == null) {
                    sets = number(s)
                    reps = numbers(r).map { if (unit.startsWith("min", ignoreCase = true)) it * 60 else it }
                    timed = timed || unit.isNotEmpty()
                }
            }
            take(load) { (_, w) -> weights = weights ?: numbers(w) }
            take(distance) { (_, n) -> km = number(n) }
            take(hours) { (_, n) -> minutes = (minutes ?: 0.0) + number(n) * 60 }
            take(mins) { (_, n) -> minutes = (minutes ?: 0.0) + number(n) }
            take(secs) { (_, n) -> seconds = number(n) }
            // 10/8/6 sem o número de séries: uma série por número
            if (reps == null) slashed.find(rest)?.let { m -> reps = numbers(m.groupValues[1]); rest = rest.replaceRange(m.range, " ") }
            take(bare) { (_, n) -> if (weights == null && reps != null) weights = numbers(n) else loose += numbers(n) }
        }

        val name = ExerciseName.squeeze(rest.replace(leftover, " ").replace(marks, " ")).replace(dashes, "").replace(link, "").clean()
    }

    companion object {
        private const val ODD = "Algum número está fora do normal."
        // o \b e o \w do Android contam as letras com acento; os do JavaScript, não
        private const val W = "[A-Za-z0-9_]"
        private const val NUM = "[0-9]+(?:[.,][0-9]+)?"
        private const val ALONE = "(?![A-Za-z0-9_.,])"
        private const val AFTER_NOTHING = "(?<![A-Za-z0-9_.,])"
        private const val TIMES = "$SPACE*[x×]$SPACE*"
        private const val SPLIT = "$SPACE*[/-]$SPACE*"
        private fun many(item: String) = "$item(?:$SPLIT$item)*"
        private fun regex(pattern: String) = Regex(pattern, RegexOption.IGNORE_CASE)
        private fun word(options: String) = "(?<!$W)(?:$options)(?!$W)"

        private val lines = Regex("\\r?\\n")
        private val split = Regex(SPLIT)
        private val warmupWord = regex("${word("aquecimento|aquec|aq")}\\.?")
        private val sideWord = regex(word("(?:por|cada)$SPACE+lado"))
        private val bodyWord = regex(word("pc|peso do corpo|peso corporal|sem peso|sem carga"))
        /** 3x10x60 */
        private val setsRepsLoad = regex("([0-9]+)$TIMES([0-9]+)$TIMES($NUM)$SPACE*(?:kg|quilos?)?$ALONE")
        /** 3 séries de 10 */
        private val setsOf = regex("([0-9]+)$SPACE*s[ée]ries?$SPACE*(?:de$SPACE*)?(${many("[0-9]+")})$SPACE*(?:reps?(?!$W)|repeti[çc](?:ão|ões|oes)(?!$W))?")
        /** 3x10, 3x10-8-6, 3x45s, 3x1min */
        private val setsReps = regex("([0-9]+)$TIMES(${many("[0-9]+")})$SPACE*(s|seg|segundos?|min|minutos?)?$ALONE")
        /** 60kg, 60/70/80 kg */
        private val load = regex("(?:@|${word("com|de")})?$SPACE*(${many(NUM)})$SPACE*(?:kg|kgs|quilos?)(?!$W)")
        private val distance = regex("($NUM)$SPACE*km(?!$W)")
        private val hours = regex("($NUM)$SPACE*(?:h|horas?)(?!$W)")
        private val mins = regex("($NUM)$SPACE*(?:min|minutos?)(?!$W)")
        private val secs = regex("([0-9]+)$SPACE*(?:s|seg|segundos?)(?!$W)")
        private val slashed = Regex("$AFTER_NOTHING([0-9]+(?:$SPACE*/$SPACE*[0-9]+)+)$ALONE")
        /** O que sobrou de número: 60, @60, com 60, 60/70/80 */
        private val bare = regex("(?:@|${word("com")})?$SPACE*$AFTER_NOTHING(${many(NUM)})$ALONE")
        private val leftover = regex(word("reps?|repeti[çc](?:ão|ões|oes)|s[ée]ries?|kg"))
        private val marks = Regex("[@:;=|•·]")
        private val dashes = Regex("^(?:-$SPACE*)+|(?:$SPACE*-)+$")
        private val link = regex("$SPACE+(?:com|de|a|e)$")

        private fun number(text: String) = text.replace(',', '.').toDouble()
        private fun numbers(text: String) = text.split(split).map(::number)

        /** "3 × 10 · 60 kg", "10, 8, 6 · 60 a 80 kg", "20 min · 3 km". */
        fun describe(e: Entry): String {
            if (e.mode == Mode.CARDIO) return listOfNotNull("${comma(e.cardio?.minutes ?: 0.0)} min", e.cardio?.km?.takeIf { it > 0 }?.let { "${comma(it)} km" }).joinToString(" · ")
            val unit = if (e.mode == Mode.TIME) "s" else ""
            val reps = e.sets.map { it.reps }
            val least = e.sets.minOf { it.weight }
            val most = e.sets.maxOf { it.weight }
            return listOfNotNull(
                if (reps.distinct().size == 1) "${reps.size} × ${reps[0]}$unit" else reps.joinToString(", ") { "$it$unit" },
                if (most == 0.0) "sem carga" else if (least == most) "${comma(most)} kg" else "${comma(least)} a ${comma(most)} kg",
                "aquecimento".takeIf { e.sets[0].kind == SetKind.WARMUP }, "por lado".takeIf { e.perSide },
            ).joinToString(" · ")
        }
    }
}
