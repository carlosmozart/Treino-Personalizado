package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

enum class Trophy(val wire: String, val label: String) { WEIGHT("carga", "maior carga"), REPS("reps", "mais repetições nesta carga"), ONE_REP_MAX("e1rm", "melhor 1RM estimado") }

/** Os melhores números de um exercício: a maior carga, as repetições em cada carga e o 1RM estimado. */
data class Bests(val weight: Double = 0.0, val repsAt: Map<Double, Int> = emptyMap(), val oneRepMax: Double = 0.0) {
    internal operator fun plus(s: TrainingSet) = Bests(
        Math.max(weight, s.weight), repsAt + (s.weight to Math.max(repsAt[s.weight] ?: 0, s.reps)), Math.max(oneRepMax, Metrics.oneRepMax(s.weight, s.reps) ?: 0.0),
    )
}

/** Cada série na hora em que é marcada: contra a mesma da última vez e contra os recordes. */
object SetMarks {
    private fun before(workouts: List<Workout>, key: String, now: Workout, mode: Mode) =
        Metrics.sessionsOf(workouts, key).filter { it.entry.mode == mode && Metrics.cameBefore(it.workout, now) }

    /** As séries de trabalho da última vez; num treino normal, da última normal, se houver. */
    fun previous(workouts: List<Workout>, key: String, now: Workout, mode: Mode): List<TrainingSet>? {
        val list = before(workouts, key, now, mode)
        val normal = if (now.light != null || now.deload) null else list.lastOrNull { !it.workout.deload && it.workout.light == null }
        return (normal ?: list.lastOrNull())?.let { Metrics.workSets(it.entry) }
    }

    /** Nula no aquecimento e na série sem par. */
    fun trends(previous: List<TrainingSet>?, sets: List<TrainingSet>, mode: Mode, assisted: Boolean): List<Trend?> {
        var n = 0
        return sets.map { if (it.kind == SetKind.WORK) Metrics.compareSet(previous?.getOrNull(n++), it, mode, assisted) else null }
    }

    /** Nulo sem histórico (o primeiro treino não tem recorde) e no assistido, onde mais carga é mais ajuda. */
    fun bests(workouts: List<Workout>, key: String, now: Workout): Bests? {
        if (ExerciseName.assisted(key)) return null
        return before(workouts, key, now, Mode.REPS).ifEmpty { return null }.flatMap { Metrics.straightSets(it.entry) }.fold(Bests()) { b, s -> b + s }
    }

    fun trophies(set: TrainingSet, bests: Bests?, mode: Mode): List<Trophy> {
        if (bests == null || set.kind != SetKind.WORK || set.technique != null || mode != Mode.REPS || set.reps <= 0) return emptyList()
        val estimate = Metrics.oneRepMax(set.weight, set.reps)
        return listOfNotNull(
            Trophy.WEIGHT.takeIf { set.weight > 0 && set.weight > bests.weight }, Trophy.REPS.takeIf { bests.repsAt[set.weight]?.let { set.reps > it } == true },
            Trophy.ONE_REP_MAX.takeIf { estimate != null && bests.oneRepMax > 0 && estimate > bests.oneRepMax },
        )
    }

    /** Cada série feita contra o histórico e as feitas antes dela; e os números depois de todas. */
    fun all(sets: List<TrainingSet>, base: Bests?, mode: Mode): Pair<List<List<Trophy>>, Bests?> {
        var running = base
        val out = sets.map { s ->
            val now = running
            if (now == null || !s.done || s.kind != SetKind.WORK) return@map emptyList()
            trophies(s, now, mode).also { running = now + s }
        }
        return out to running
    }

    /** Antes da série: quanto falta para um recorde. */
    fun hint(set: TrainingSet, bests: Bests?, mode: Mode): String? {
        if (bests == null || set.kind != SetKind.WORK || mode != Mode.REPS || set.done) return null
        val kg = decimal(set.weight)
        if (set.weight > 0 && set.weight > bests.weight) return "$kg kg é a sua maior carga: recorde ao fazer a série."
        bests.repsAt[set.weight]?.let { best ->
            val need = best + 1 - set.reps
            if (need <= 0) return "Recorde de repetições com $kg kg nesta série."
            if (need <= 3) return "${if (need == 1) "Falta 1 repetição" else "Faltam $need repetições"} para o recorde com $kg kg (${best + 1})."
        }
        val estimate = Metrics.oneRepMax(set.weight, set.reps)
        if (estimate == null || bests.oneRepMax <= 0) return null
        val percent = Math.round(estimate / bests.oneRepMax * 100)
        return if (percent in 90..99) "$percent% do seu melhor 1RM estimado." else if (percent >= 100 && estimate > bests.oneRepMax) "Esta série bate o seu melhor 1RM estimado." else null
    }
}
