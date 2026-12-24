package com.treinopersonalizado.core.training

import java.text.Normalizer

/** MET de cada modalidade sem usar a distância (2024 Adult Compendium; os códigos estão em calories.ts). */
enum class CardioKind(val wire: String, internal val met: Double) {
    RUN("corrida", 7.5), WALK("caminhada", 3.8), TREADMILL("esteira", 6.0), BIKE("bicicleta", 6.8), SPINNING("spinning", 9.0),
    ELLIPTICAL("eliptico", 6.0), STAIRS("escada", 9.3), ROWING("remo", 5.0), ROPE("corda", 11.0), OTHER("outro", 6.0)
}

/** `measured` falso: a duração da força foi estimada. */
data class WorkoutCalories(val kcal: Int, val measured: Boolean, val strengthMinutes: Int)

/** Gasto do treino, sempre estimado: MET × peso × tempo. */
object Calories {
    private const val SECONDS_PER_SET = 45

    private val kinds = listOf(
        Regex("spinning|\\bspin\\b") to CardioKind.SPINNING,
        Regex("bicicleta|\\bbike\\b|ciclismo|ergometrica|pedal") to CardioKind.BIKE,
        Regex("eliptic|transport") to CardioKind.ELLIPTICAL,
        Regex("escada|stair|simulador de") to CardioKind.STAIRS,
        Regex("\\bremo\\b|remada") to CardioKind.ROWING,
        Regex("pular corda|\\bcorda\\b") to CardioKind.ROPE,
        Regex("caminhada|\\bandar\\b") to CardioKind.WALK,
        Regex("corrida|\\bcorrer\\b|trote") to CardioKind.RUN,
        Regex("esteira") to CardioKind.TREADMILL,
    )
    private val accents = Regex("[\\u0300-\\u036f]")

    fun kindOf(name: String): CardioKind {
        val n = accents.replace(Normalizer.normalize(name, Normalizer.Form.NFD), "").lowercase()
        return kinds.firstOrNull { it.first.containsMatchIn(n) }?.second ?: CardioKind.OTHER
    }

    /** No plano: até que velocidade (km/h) vale cada MET. */
    private val speeds = listOf(
        3.2 to 2.3, 4.0 to 2.8, 4.5 to 3.0, 5.6 to 3.8, 6.4 to 4.8, 7.2 to 5.5, 8.0 to 7.0, 8.8 to 8.5, 9.6 to 9.0, 10.7 to 9.3,
        11.2 to 10.5, 12.0 to 11.0, 12.8 to 11.8, 13.8 to 12.0, 14.4 to 12.5, 14.9 to 13.0, 17.7 to 14.8,
    )

    /** Só na esteira, na caminhada e na corrida a distância diz o esforço. */
    fun cardioMet(kind: CardioKind, minutes: Double, km: Double): Double {
        val bySpeed = kind == CardioKind.RUN || kind == CardioKind.WALK || kind == CardioKind.TREADMILL
        if (!(minutes > 0) || !(km > 0) || !bySpeed) return kind.met
        val kmh = km / (minutes / 60)
        return speeds.firstOrNull { kmh < it.first }?.second ?: 16.8
    }

    /** De 4,2 a 6,0, pela carga relativa ao corpo e pelas séries por minuto. */
    private fun strengthMet(sets: List<TrainingSet>, bodyKg: Double, minutes: Double): Double {
        val reps = sets.fold(0.0) { n, s -> n + s.reps }
        val volume = sets.fold(0.0) { n, s -> n + s.reps * s.weight }
        val relative = if (reps != 0.0) volume / reps / bodyKg else 0.25
        val density = if (minutes != 0.0) sets.size / minutes else 0.12
        return Math.max(4.2, Math.min(6.0, 4.1 + Math.min(1.4, Math.max(0.0, relative) * 1.25) + Math.min(0.5, density * 2)))
    }

    private fun kcal(met: Double, bodyKg: Double, minutes: Double) = met * bodyKg * (minutes / 60)

    fun of(workout: Workout, bodyKg: Double, restSeconds: Int): WorkoutCalories? {
        if (bodyKg == 0.0 || workout.entries.isEmpty()) return null
        var total = 0.0
        var cardio = 0.0
        for (e in workout.entries) {
            val c = e.cardio?.takeIf { e.mode == Mode.CARDIO } ?: continue
            cardio += c.minutes
            total += kcal(cardioMet(kindOf(e.name), c.minutes, c.km), bodyKg, c.minutes)
        }
        val strength = workout.entries.filter { it.mode != Mode.CARDIO }
        val estimated = strength.sumOf { it.sets.size } * (SECONDS_PER_SET + restSeconds) / 60.0
        val duration = workout.durationMin?.takeIf { it != 0.0 }
        var minutes = if (duration != null) Math.max(0.0, duration - cardio) else estimated
        var measured = duration != null
        // cronômetro que só começou no fim: abaixo de metade do mínimo físico, vale a estimativa
        if (measured && estimated > 0 && minutes < estimated * 0.5) {
            minutes = estimated
            measured = false
        }
        // a ajuda não é carga levantada
        val sets = strength.flatMap { e -> Metrics.workSets(e).map { if (Load.isAssisted(e.name)) it.copy(weight = 0.0) else it } }
        if (sets.isNotEmpty()) {
            total += kcal(strengthMet(sets, bodyKg, minutes), bodyKg, minutes)
        } else {
            minutes = 0.0
            measured = true
        }
        return if (total <= 0) null else WorkoutCalories(Math.round(total).toInt(), measured, Math.round(minutes).toInt())
    }
}
