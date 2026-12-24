package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

/** Um exercício reserva do plano. */
data class Alternative(val name: String, val mode: Mode)

/** O cardio do treino em andamento. `level`: a resistência do aparelho. */
data class CardioWork(val minutes: Double, val km: Double, val done: Boolean = false, val level: Int? = null)

/**
 * Um exercício do treino em andamento. `open` tem as séries, a sugestão e o equipamento; o resto é o que a
 * pessoa pode mexer no dia. `slotId` é o exercício do plano, e não muda ao trocar pela reserva.
 */
data class SessionExercise(
    val slotId: String,
    val open: OpenExercise,
    val key: String = ExerciseName.key(open.name),
    val optional: Boolean = false,
    /** Meta por série, no exercício por tempo. */
    val seconds: Int? = null,
    val repHold: Int? = null,
    val cardio: CardioWork? = null,
    val note: String = "",
    /** 0 = sem cronômetro; nulo = o padrão de Perfil. */
    val restSeconds: Int? = null,
    val tip: String? = null,
    val alternatives: List<Alternative> = emptyList(),
    /** O nome do plano, quando trocado. */
    val swappedFrom: String? = null,
    /** A mesma marca nos vizinhos forma um superset. */
    val superset: String? = null,
    val supersetRest: Int? = null,
    /** O dia e o plano de onde veio, quando juntado a este treino. */
    val fromDay: Weekday? = null,
    val fromPlan: String? = null,
    val sideRestSeconds: Int? = null,
    val lockWeight: Boolean = false,
) {
    val name get() = open.name
    val mode get() = open.mode
    val sets get() = open.sets
    val done: Boolean get() = if (mode == Mode.CARDIO) cardio?.done == true else sets.isNotEmpty() && sets.all { it.done }

    internal fun with(sets: List<TrainingSet>) = copy(open = open.copy(sets = sets))
}

/** O treino em andamento. Nada aqui muda o original: cada ação devolve outro. */
data class ActiveSession(
    val id: String,
    val date: String,
    val startedAt: String,
    /** Vazio no treino livre. */
    val planId: String,
    val day: Weekday,
    val dayName: String,
    val exercises: List<SessionExercise>,
    /** Treino de um dia passado: a duração é a informada, não a do relógio. */
    val backdatedMin: Int? = null,
    val form: DailyForm? = null,
    val light: LightKind? = null,
    val pausedAt: String? = null,
    val pausedMs: Long? = null,
    val lastActivityAt: String? = null,
    /** Aberto para olhar; o relógio ainda não conta. */
    val preview: Boolean = false,
    val autoFinished: Boolean = false,
    /** Os dias juntados, "plano:dia". */
    val joined: List<String> = emptyList(),
    val watchReminded: Boolean = false,
)

internal const val MAX_SETS = 20
internal const val MAX_EXERCISES = 30
