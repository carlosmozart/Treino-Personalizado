package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

/** O treino do ciclo numa data. `skipped`: semana de deload marcada, que não conta para o ciclo. */
data class CycleDay(val week: Int, val cycle: Int, val trainingMax: Double, val skipped: Boolean, val sets: List<TrainingSet>)

/** 5/3/1: três séries por treino, calculadas da carga máxima de treino. O ciclo anda um treino por vez e é da posição no plano. */
object Cycle {
    class Week(val sets: List<RampStep>, val deload: Boolean = false)

    val WEEKS = listOf(
        Week(listOf(RampStep(65.0, 5), RampStep(75.0, 5), RampStep(85.0, 5))),
        Week(listOf(RampStep(70.0, 3), RampStep(80.0, 3), RampStep(90.0, 3))),
        Week(listOf(RampStep(75.0, 5), RampStep(85.0, 3), RampStep(95.0, 1))),
        Week(listOf(RampStep(40.0, 5), RampStep(50.0, 5), RampStep(60.0, 5)), deload = true),
    )

    fun follows(ex: PlanExercise): Boolean = !Load.isAssisted(ex.name) && (ex.follows531 || (ex.trainingMax ?: 0.0) != 0.0)

    private fun isHere(w: Workout, e: Entry, plan: Plan, day: Weekday, ex: PlanExercise): Boolean {
        if (e.added || (e.slotPlan ?: w.planId) != plan.id) return false
        val from = e.slotDay ?: w.day
        if (e.slot.isNullOrEmpty()) return from == day
        val there = from != null && plan.days[from].orEmpty().any { it.id == e.slot }
        return e.slot == ex.id && (from == day || !there)
    }

    /**
     * Anda com cada treino, desde a TM, que fez as três séries nesta posição. Dia leve e deload de fora
     * não andam; a quarta etapa já é o deload do método e vale na semana marcada como deload.
     */
    fun position(workouts: List<Workout>, plan: Plan, day: Weekday, ex: PlanExercise, date: String): Pair<Int, Int> {
        var n = 0
        var last = ""
        for ((w, e) in Metrics.sessionsOf(workouts, ExerciseName.key(ex.name))) {
            if (w.date < (ex.trainingMaxSince ?: "") || w.date >= date || w.id == last || e.mode != Mode.REPS || w.light != null) continue
            if (w.deload && n % 4 != 3) continue
            if (!isHere(w, e, plan, day, ex) || Metrics.straightSets(e).size < 3) continue
            n++
            last = w.id
        }
        return n % 4 + 1 to n / 4
    }

    fun sets(trainingMax: Double, week: Int, step: Double, stack: List<Double>?): List<TrainingSet> {
        val w = WEEKS[week - 1]
        return w.sets.mapIndexed { i, s ->
            val raw = trainingMax * s.percent / 100
            val weight = if (stack.isNullOrEmpty()) Math.max(0.0, roundKg(Math.round(raw / step) * step)) else Load.nearest(raw, stack)
            val open = i == w.sets.lastIndex && !w.deload
            TrainingSet(s.reps, weight, failure = open, amrap = open)
        }
    }

    /** Fora de um plano (`plan` nulo), o primeiro treino do ciclo. */
    fun today(data: TrainingData, plan: Plan?, day: Weekday, ex: PlanExercise, date: String): CycleDay {
        val (week, cycle) = if (plan == null) 1 to 0 else position(data.workouts, plan, day, ex, date)
        val step = Equipment.step(ex.name, ex.increment, data.settings) ?: Progression.DEFAULT_INCREMENT
        val stack = Equipment.owned(ex.name, ex.stack, data.settings.dumbbells)?.stack
        val max = ex.trainingMax ?: 0.0
        return CycleDay(week, cycle, max, Deload.isDeloadDate(data.settings, date) && week != 4, sets(max, week, step, stack))
    }
}
