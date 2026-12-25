package com.treinopersonalizado.core.watch

import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.Metrics
import com.treinopersonalizado.core.training.Schedule
import com.treinopersonalizado.core.training.Workout
import java.util.Locale
import java.util.TimeZone

/** `kind`: o número da fase no Health Connect. */
data class SleepStage(val span: Span, val kind: Int)
data class SleepSession(val span: Span, val stages: List<SleepStage>)
/** Em minutos; `asleep` não conta o tempo acordado. */
data class Night(val span: Span, val asleep: Int, val deep: Int, val rem: Int, val light: Int)
data class Trend(val average: Int?, val days: Int, val best: Int?)
enum class SleepBand(val wire: String, val label: String, internal val minutes: IntRange) {
    SHORT("curta", "Menos de 6 h", Int.MIN_VALUE..359), MIDDLE("media", "De 6 a 7 h", 360..419), GOOD("boa", "7 h ou mais", 420..Int.MAX_VALUE)
}
/** `change`: o volume comparado ao normal do mesmo treino, em %; nulo com menos de 2 treinos. */
data class BandChange(val band: SleepBand, val workouts: Int, val change: Int?)

/** O sono que o relógio grava, e o treino depois dele (watch.ts e watch-trends.ts). */
class Sleep(private val zone: TimeZone) {
    /** A noite que terminou neste dia: a sessão mais longa entre as 12 h da véspera e as 18 h. Os cochilos ficam de fora. */
    fun night(sessions: List<SleepSession>, date: String): Night? {
        val from = Dates.at(Dates.addDays(date, -1), 12, zone)
        val to = Dates.at(date, 18, zone)
        val s = sessions.filter { it.span.end > from && it.span.end <= to && it.span.length > 0 }.maxByOrNull { it.span.length } ?: return null
        fun total(vararg kinds: Int) = s.stages.filter { it.kind in kinds }.sumOf { minutes(it.span) }
        return Night(s.span, Math.max(0, minutes(s.span) - total(AWAKE, OUT_OF_BED, AWAKE_IN_BED)), total(DEEP), total(REM), total(LIGHT))
    }

    private fun minutes(s: Span) = Math.max(0, Math.round(s.length / 60_000.0).toInt())

    companion object {
        private const val AWAKE = 1
        private const val OUT_OF_BED = 3
        private const val LIGHT = 4
        private const val DEEP = 5
        private const val REM = 6
        private const val AWAKE_IN_BED = 7
        private const val HISTORY_DAYS = 180

        /** "7 h 12 min" */
        fun text(minutes: Int): String = listOfNotNull((minutes / 60).takeIf { it > 0 }?.let { "$it h" }, (minutes % 60).takeIf { it > 0 || minutes < 60 }?.let { "$it min" }).joinToString(" ")

        /** Sugestão para o "Sono" do check-in, de 1 a 5. */
        fun score(minutes: Int): Int = (minutes / 60 - 3).coerceIn(1, 5)

        /** Os dias sem dado não entram. */
        fun trend(values: List<Int?>): Trend = values.filterNotNull().filter { it > 0 }.let { got -> if (got.isEmpty()) Trend(null, 0, null) else Trend(Math.round(got.sumOf { it.toLong() } / got.size.toDouble()).toInt(), got.size, got.max()) }

        /**
         * O treino depois de cada faixa de sono, comparado à média dos outros com o mesmo nome em 180 dias
         * (ao menos dois): assim um treino de pernas não é comparado com um de braço.
         */
        fun beforeWorkouts(workouts: List<Workout>, asleep: Map<String, Int?>, today: String): List<BandChange> {
            val recent = workouts.filter { it.date in Dates.addDays(today, -HISTORY_DAYS)..today }.map { Triple(it.date, Schedule.withoutWeekday(it.dayName.orEmpty()).lowercase(Locale.ROOT), Metrics.volume(it)) }.filter { (_, name, volume) -> name.isNotEmpty() && volume > 0 }
            val same = recent.groupBy({ it.second }, { it.third })
            val changes = recent.mapNotNull { (date, name, volume) ->
                val minutes = asleep[date] ?: return@mapNotNull null
                val all = same.getValue(name).takeIf { it.size >= 3 } ?: return@mapNotNull null
                val normal = (all.fold(0.0, Double::plus) - volume) / (all.size - 1)
                if (normal <= 0) null else SleepBand.entries.first { minutes in it.minutes } to (volume / normal - 1) * 100
            }
            return SleepBand.entries.map { band ->
                val got = changes.filter { it.first == band }.map { it.second }
                BandChange(band, got.size, if (got.size < 2) null else Math.round(got.fold(0.0, Double::plus) / got.size).toInt())
            }
        }
    }
}
