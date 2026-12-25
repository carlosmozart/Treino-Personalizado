package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

enum class Mode(val wire: String) { REPS("reps"), TIME("time"), CARDIO("cardio") }
enum class SetKind(val wire: String) { WORK("work"), WARMUP("warmup") }
enum class Technique(val wire: String, val label: String) { DROP("drop", "drop-set"), REST_PAUSE("restpause", "rest-pause") }

/** Como o treino ficou mais leve: carga 10% menor ou uma série a menos por exercício. */
enum class LightKind(val wire: String) { LOAD("carga"), SETS("series") }
enum class LoadSource(val wire: String) { AUTO("auto"), LAST("last"), PLAN("plan") }
enum class Weekday(val wire: String, internal val full: String) {
    MON("SEG", "Segunda"), TUE("TER", "Terça"), WED("QUA", "Quarta"), THU("QUI", "Quinta"), FRI("SEX", "Sexta"), SAT("SAB", "Sábado"), SUN("DOM", "Domingo")
}

/** Uma série, feita ou por fazer. Por tempo, `reps` são os segundos. */
data class TrainingSet(
    val reps: Int,
    val weight: Double,
    val kind: SetKind = SetKind.WORK,
    /** Foi até a falha. */
    val failure: Boolean = false,
    /** A falha estava no plano: é o objetivo da série, não sinal de carga pesada. */
    val amrap: Boolean = false,
    val backoff: Boolean = false,
    val technique: Technique? = null,
    val rpe: Double? = null,
    val done: Boolean = false,
    /** Aquecimento posto pela rampa automática. */
    val auto: Boolean = false,
    /** Quando foi marcada. */
    val at: String? = null,
    /** Descanso só depois desta série, no treino em andamento (0 = sem). */
    val rest: Int? = null,
    val note: String? = null,
)

data class Cardio(val minutes: Double, val km: Double = 0.0, val level: Int? = null)

data class Entry(
    val name: String,
    val mode: Mode,
    val sets: List<TrainingSet>,
    val key: String = ExerciseName.key(name),
    val perSide: Boolean = false,
    /** Registro antigo, sem as séries de verdade. */
    val aggregated: Boolean = false,
    val added: Boolean = false,
    val slot: String? = null,
    val slotDay: Weekday? = null,
    val slotPlan: String? = null,
    val cardio: Cardio? = null,
    val note: String? = null,
)

/** Check-in do dia, de 1 a 5. */
data class DailyForm(val sleep: Int? = null, val energy: Int? = null, val soreness: Int? = null, val stress: Int? = null)

data class Workout(
    val id: String,
    val date: String,
    val entries: List<Entry>,
    val startedAt: String? = null,
    val endedAt: String? = null,
    val planId: String? = null,
    val day: Weekday? = null,
    val deload: Boolean = false,
    val light: LightKind? = null,
    val form: DailyForm? = null,
    /** Minutos do cronômetro, sem as pausas. */
    val durationMin: Double? = null,
    val dayName: String? = null,
    /** Do plano, sem nenhuma série feita: oferecidos no próximo treino. */
    val skipped: List<String> = emptyList(),
    /** Salvo sozinho, depois de esquecido aberto. */
    val autoFinished: Boolean = false,
)

data class Finisher(val technique: Technique, val sets: Int)
data class Backoff(val percent: Double, val reps: Int? = null)

sealed interface FailurePlan {
    data object Last : FailurePlan
    data object All : FailurePlan
    /** 1 = a primeira. */
    data class Chosen(val positions: List<Int>) : FailurePlan
}

data class PlanExercise(
    val id: String,
    val name: String,
    val sets: Int,
    val reps: Int,
    val weight: Double,
    val mode: Mode = Mode.REPS,
    val repMin: Int? = null,
    val repMax: Int? = null,
    val seconds: Int? = null,
    val increment: Double? = null,
    val perSide: Boolean = false,
    val lockWeight: Boolean = false,
    val finisher: Finisher? = null,
    val backoff: Backoff? = null,
    val toFailure: FailurePlan? = null,
    val stack: List<Double>? = null,
    val warmupSets: Int = 0,
    val follows531: Boolean = false,
    /** Carga máxima de treino do 5/3/1. */
    val trainingMax: Double? = null,
    val trainingMaxSince: String? = null,
    val optional: Boolean = false,
    val minutes: Double = 0.0,
    val km: Double = 0.0,
    val restSeconds: Int? = null,
    val superset: String? = null,
    val supersetRest: Int? = null,
    val sideRestSeconds: Int? = null,
    val repHold: Int? = null,
    val tip: String? = null,
    val alternatives: List<Alternative> = emptyList(),
)

data class Plan(
    val id: String, val days: Map<Weekday, List<PlanExercise>>, val linear: Boolean = false, val names: Map<Weekday, String> = emptyMap(),
    val focus: Map<Weekday, String> = emptyMap(),
    /** Dias que não contam na meta da semana. */
    val optionalDays: Set<Weekday> = emptySet(),
    /** Rotação A/B/C; nula na semana fixa. */
    val rotation: Rotation? = null,
) {
    fun has(day: Weekday) = !days[day].isNullOrEmpty()
}

/** A volta: treinos, que podem se repetir, e descansos (nulos). */
data class Rotation(
    val order: List<Weekday?>, val perWeek: Int,
    /** Treinos antes deste instante não contam para achar o próximo. */
    val restartAt: String? = null,
    /** De que lugar a volta segue depois de `restartAt`. */
    val startIndex: Int? = null,
)

data class RampStep(val percent: Double, val reps: Int)

data class TrainingSettings(
    val source: LoadSource = LoadSource.AUTO,
    /** O passo escolhido para cada exercício, pela chave do nome. */
    val steps: Map<String, Double> = emptyMap(),
    val dumbbells: List<Double> = emptyList(),
    val newSets: Int = 0,
    val newReps: Int = 0,
    val autoWarmup: Boolean = false,
    val ramp: List<RampStep> = emptyList(),
    val plates: List<Double> = emptyList(),
    val barWeight: Double? = null,
    val barWeights: Map<BarKind, Double> = emptyMap(),
    val exerciseBars: Map<String, BarKind> = emptyMap(),
    val weekStart: WeekStart = WeekStart.MONDAY,
    val deloadWeek: String? = null,
    val deloadEvery: Int = 0,
    val deloadSuggest: Boolean = true,
    val restSeconds: Int = 90,
    /** Descanso depois do aquecimento; nulo = o das outras séries. */
    val warmupRest: Int? = null,
)

data class TrainingData(val workouts: List<Workout>, val plans: List<Plan> = emptyList(), val settings: TrainingSettings = TrainingSettings(), val activePlanId: String? = null)
