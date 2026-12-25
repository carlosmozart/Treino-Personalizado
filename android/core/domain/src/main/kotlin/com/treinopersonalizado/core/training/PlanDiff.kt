package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

data class RepTarget(val reps: Int, val min: Int?, val max: Int?) {
    val text get() = if ((min ?: 0) != 0 && (max ?: 0) != 0 && min != max) "$min–$max" else "$reps"
}

/** O que saiu diferente do plano. `slot` é o id do exercício no dia. */
sealed interface PlanChange {
    val slot: String
    val name: String

    data class Swap(override val slot: String, override val name: String, val to: String) : PlanChange
    data class Sets(override val slot: String, override val name: String, val from: Int, val to: Int) : PlanChange
    data class Reps(override val slot: String, override val name: String, val from: RepTarget, val to: RepTarget) : PlanChange
    data class Seconds(override val slot: String, override val name: String, val from: Int, val to: Int) : PlanChange
    /** Só da carga travada: a outra anda pela progressão. */
    data class Weight(override val slot: String, override val name: String, val from: Double, val to: Double) : PlanChange
    data class Dropped(override val slot: String, override val name: String) : PlanChange

    val text get() = when (this) {
        is Swap -> "$name → $to"
        is Sets -> "$name: $from → $to séries"
        is Reps -> "$name: ${from.text} → ${to.text} repetições"
        is Seconds -> "$name: $from → $to s"
        is Weight -> "$name: carga travada ${decimal(from)} kg → ${decimal(to)} kg"
        is Dropped -> "$name: ficou de fora. Tirar do plano"
    }
}

/** No fim do treino: o que mudou em relação ao plano e o que a pessoa escolhe levar para ele. */
object PlanDiff {
    /** Com repetições fixas, uma ou duas de diferença são o dia a dia. */
    private const val FIXED_TOLERANCE = 3

    private fun day(plan: Plan?, w: Workout) = if (plan == null || w.planId != plan.id) null else w.day?.let { plan.days[it].orEmpty() }

    /** O número igual em todas as séries comuns: até a falha, back-off e técnicas variam de propósito. */
    private fun <T> uniform(e: Entry, pick: (TrainingSet) -> T): T? = Metrics.straightSets(e).filter { !it.amrap && !it.backoff }.map(pick).distinct().singleOrNull()

    /** Fora da faixa, ela cresce até as repetições feitas; dentro, é a progressão andando. */
    fun reps(ex: PlanExercise, done: Int): RepTarget? {
        if (done <= 0) return null
        val min = ex.repMin?.takeIf { it > 0 } ?: ex.reps
        val max = ex.repMax?.takeIf { it != 0 && it >= min } ?: Math.max(min, ex.reps)
        if (done in min..max) return null
        val fixed = min == max && (ex.repMin ?: 0) == 0 && (ex.repMax ?: 0) == 0
        if (fixed) return if (Math.abs(done - min) >= FIXED_TOLERANCE) RepTarget(done, ex.repMin, ex.repMax) else null
        val high = Math.max(max, done)
        return RepTarget(high, Math.min(min, done), high)
    }

    fun of(plan: Plan?, w: Workout): List<PlanChange> {
        val day = day(plan, w) ?: return emptyList()
        val out = mutableListOf<PlanChange>()
        val seen = mutableSetOf<String>()
        for (e in w.entries) {
            // o exercício de um dia juntado fica com o plano dele
            if (e.added || !e.slotPlan.isNullOrEmpty() || (e.slotDay != null && e.slotDay != w.day)) continue
            val ex = day.firstOrNull { it.id == e.slot } ?: continue
            seen += ex.id
            if (e.key != ExerciseName.key(ex.name)) {
                out += PlanChange.Swap(ex.id, ex.name, e.name)
                continue
            }
            // no 5/3/1, no dia leve e na semana leve os números são do dia, não do plano
            if (e.mode == Mode.CARDIO || e.mode != ex.mode || Cycle.follows(ex) || w.light != null || w.deload) continue
            val sets = Metrics.workSets(e).size.coerceAtMost(20)
            if (sets > 0 && sets != ex.sets) out += PlanChange.Sets(ex.id, ex.name, ex.sets, sets)
            val done = uniform(e) { it.reps }
            if (e.mode == Mode.TIME) {
                if (done != null && (ex.seconds ?: 0) != 0 && done != ex.seconds) out += PlanChange.Seconds(ex.id, ex.name, ex.seconds!!, done)
                continue
            }
            done?.let { reps(ex, it) }?.let { out += PlanChange.Reps(ex.id, ex.name, RepTarget(ex.reps, ex.repMin, ex.repMax), it) }
            val weight = uniform(e) { it.weight }
            if (ex.lockWeight && weight != null && weight != ex.weight) out += PlanChange.Weight(ex.id, ex.name, ex.weight, weight)
        }
        return out + day.filter { !it.optional && it.id !in seen }.map { PlanChange.Dropped(it.id, it.name) }
    }

    /** Leva as mudanças escolhidas ao dia. O que o plano já não tem fica de fora. */
    fun apply(plan: Plan, day: Weekday, changes: List<PlanChange>, workouts: List<Workout>, edit: PlanEdit): Plan = changes.fold(plan) { p, c ->
        val ex = p.days[day].orEmpty().firstOrNull { it.id == c.slot }
        when {
            ex == null -> p
            c is PlanChange.Swap -> if (ExerciseName.key(ex.name) == ExerciseName.key(c.name)) edit.swap(p, day, c.slot, c.to, workouts) else p
            c is PlanChange.Dropped -> edit.remove(p, day, c.slot)
            else -> edit.update(p, day, c.slot) {
                when (c) {
                    is PlanChange.Sets -> it.copy(sets = c.to)
                    is PlanChange.Reps -> it.copy(reps = c.to.reps, repMin = c.to.min, repMax = c.to.max)
                    is PlanChange.Seconds -> it.copy(seconds = c.to)
                    is PlanChange.Weight -> it.copy(weight = c.to)
                    else -> it
                }
            }
        }
    }

    /** Os acrescentados no treino que o dia do plano ainda não tem. */
    fun added(plan: Plan?, w: Workout): List<Entry> {
        val have = day(plan, w)?.map { ExerciseName.key(it.name) } ?: return emptyList()
        return w.entries.filter { it.added && it.key !in have }
    }

    fun addAll(plan: Plan, w: Workout, keys: List<String>, edit: PlanEdit, makeId: () -> String): Plan =
        added(plan, w).filter { it.key in keys }.fold(plan) { p, e -> edit.add(p, w.day!!, edit.fromEntry(e, makeId())) }
}
