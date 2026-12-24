package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName
import java.util.TimeZone

/** Agora, no fuso do aparelho. */
data class Moment(val ms: Long, val zone: TimeZone) {
    val today: String get() = Dates.keyAt(ms, zone)
}

/** Séries de trabalho por semana que a pessoa quer para um grupo. */
data class SetRange(val min: Double, val max: Double)

/** O que as consultas (KT15.1) leem. `groups` traz o grupo muscular pela chave do nome, com os exercícios próprios. */
data class QueryData(
    val training: TrainingData,
    val groups: Map<String, String>,
    val weighIns: List<WeighIn> = emptyList(),
    val profileKg: Double? = null,
    val sex: Sex = Sex.UNKNOWN,
    val goal: WeightGoal? = null,
    val volume: VolumeOptions? = null,
    val checkins: Set<String> = emptySet(),
    val setTargets: Map<String, SetRange> = emptyMap(),
    val restSeconds: Int = 90,
) {
    val workouts get() = training.workouts
    fun groupOf(name: String): String? = groups[ExerciseName.key(name)]
}

/** Os grupos da biblioteca, na ordem da tela. */
object Groups {
    const val CARDIO = "Cardio"
    val STRENGTH = listOf("Peito", "Costas", "Ombro", "Bíceps", "Tríceps", "Pernas (Quadríceps)", "Pernas (Posterior/Glúteo)", "Panturrilha", "Abdômen / Core")
}
