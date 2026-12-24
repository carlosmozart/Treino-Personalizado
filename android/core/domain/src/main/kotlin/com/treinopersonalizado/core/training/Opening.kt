package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

/** Um exercício do treino aberto: as séries por fazer e, quando houve sugestão, a decisão que as preencheu. */
data class OpenExercise(
    val name: String,
    val mode: Mode,
    val sets: List<TrainingSet>,
    val decision: Decision? = null,
    val owned: OwnedLoads? = null,
    val perSide: Boolean = false,
    /** A rampa automática em uso, para acompanhar a carga do dia. */
    val warmup: WarmupConfig? = null,
)

/** Como o treino abre: a decisão da progressão, as técnicas do plano, o aquecimento e o dia mais leve. */
object Opening {
    /** O treino do plano aberto numa data. */
    fun open(data: TrainingData, planId: String, day: Weekday, date: String): List<OpenExercise> {
        val plan = data.plans.first { it.id == planId }
        return plan.days[day].orEmpty().map { exercise(data, plan, day, it, date) }
    }

    fun exercise(data: TrainingData, plan: Plan, day: Weekday, ex: PlanExercise, date: String): OpenExercise {
        val owned = if (ex.mode == Mode.CARDIO) null else Equipment.owned(ex.name, ex.stack, data.settings.dumbbells)
        val (sets, decision) = sets(data, ex, plan.linear, originIn(plan, ex), { Cycle.today(data, plan, day, ex, date) }, date, owned)
        val out = OpenExercise(ex.name, ex.mode, sets, decision, owned, ex.perSide && ex.mode == Mode.REPS)
        if (ex.warmupSets > 0 && ex.mode == Mode.REPS) return halfWarmup(out, Math.min(5, ex.warmupSets))
        return autoWarmup(out, data.settings)
    }

    /** Outro exercício no lugar do planejado: as séries, a faixa e as técnicas do plano, com a carga do histórico do novo. */
    fun substitute(data: TrainingData, planned: PlanExercise, name: String, linear: Boolean, date: String): OpenExercise {
        val ex = planned.copy(name = name, weight = 0.0, stack = null, trainingMax = null, follows531 = false)
        val owned = if (ex.mode == Mode.CARDIO) null else Equipment.owned(name, null, data.settings.dumbbells)
        val (sets, decision) = sets(data, ex, linear, null, { error("sem ciclo") }, date, owned)
        return autoWarmup(OpenExercise(name, ex.mode, sets, decision, owned), data.settings)
    }

    /** Exercício posto no treino sem estar no plano: a carga e as repetições da última vez. */
    fun free(data: TrainingData, name: String, mode: Mode, date: String): OpenExercise {
        val owned = Equipment.owned(name, null, data.settings.dumbbells)
        if (mode == Mode.CARDIO) return OpenExercise(name, mode, emptyList())
        val last = Metrics.lastBefore(Metrics.normal(data.workouts), ExerciseName.key(name), date, mode)?.let { Metrics.workSets(it.entry) }.orEmpty()
        val count = last.size.orIfZero(data.settings.newSets).orIfZero(3)
        val reps = if (mode == Mode.TIME) last.firstOrNull()?.reps ?: 30 else (last.firstOrNull()?.reps ?: 0).orIfZero(data.settings.newReps).orIfZero(10)
        val sets = List(count) { TrainingSet(reps, settle(startWeight(last) ?: 0.0, owned)) }
        return autoWarmup(OpenExercise(name, mode, sets, owned = owned), data.settings)
    }

    private fun Int.orIfZero(other: Int) = if (this != 0) this else other
    private fun settle(weight: Double, owned: OwnedLoads?) = if (weight > 0) Load.nearest(weight, owned?.stack) else weight

    /** A carga da última série normal: nem drop-set, nem back-off. */
    private fun startWeight(last: List<TrainingSet>): Double? = (last.lastOrNull { it.technique == null && !it.backoff } ?: last.lastOrNull())?.weight

    private fun differs(a: PlanExercise, b: PlanExercise): Boolean {
        val x = repRange(a.reps, a.repMin, a.repMax)
        val y = repRange(b.reps, b.repMin, b.repMax)
        return Cycle.follows(a) != Cycle.follows(b) || x.max < y.min || y.max < x.min
    }

    /** De qual posição é cada registro, só quando o plano tem o exercício em faixa ou método diferente. */
    private fun originIn(plan: Plan, ex: PlanExercise): ((Workout, Entry) -> Origin)? {
        val key = ExerciseName.key(ex.name)
        fun same(p: PlanExercise) = p.mode == Mode.REPS && ExerciseName.key(p.name) == key
        if (plan.days.values.flatten().none { it !== ex && same(it) && differs(it, ex) }) return null
        return { w, e ->
            val day = e.slotDay ?: w.day
            val slot = if (e.slot.isNullOrEmpty() || (e.slotPlan ?: w.planId) != plan.id) null else plan.days[day].orEmpty().find { it.id == e.slot && same(it) }
            if (slot == null) Origin.UNKNOWN else if (slot === ex || !differs(slot, ex)) Origin.SAME else Origin.OTHER
        }
    }

    private fun sets(data: TrainingData, ex: PlanExercise, linear: Boolean, origin: ((Workout, Entry) -> Origin)?, cycle: () -> CycleDay, date: String, owned: OwnedLoads?): Pair<List<TrainingSet>, Decision?> {
        if (ex.mode == Mode.CARDIO) return emptyList<TrainingSet>() to null
        val settings = data.settings
        val key = ExerciseName.key(ex.name)
        val isReps = ex.mode == Mode.REPS
        val auto = settings.source == LoadSource.AUTO
        val range = repRange(ex.reps, ex.repMin, ex.repMax)

        val last = (if (isReps && auto) Progression.comparable(data.workouts, key, range, origin, date).sessions.lastOrNull() else null)
            ?: Metrics.lastBefore(Metrics.normal(data.workouts), key, date, ex.mode)
        val lastSets = last?.let { Metrics.workSets(it.entry) }.orEmpty()
        val count = ex.sets.orIfZero(lastSets.size).orIfZero(settings.newSets).orIfZero(3)
        val reps = if (!isReps) ex.seconds ?: lastSets.firstOrNull()?.reps ?: 30
        else (if (linear) range.max else range.min).orIfZero(lastSets.firstOrNull()?.reps ?: 0).orIfZero(settings.newReps).orIfZero(10)
        val weight = if (settings.source == LoadSource.PLAN) ex.weight else startWeight(lastSets) ?: ex.weight

        fun same(reps: Int, weight: Double) = List(count) { TrainingSet(reps, weight) }
        fun finish(sets: List<TrainingSet>) = if (!isReps) sets
        else Schemes.toFailure(Schemes.finisher(Schemes.backoff(sets, ex.backoff, Equipment.warmupConfig(ex.name, settings), owned?.stack, ex.name), ex.finisher, lastSets, ex.name, owned?.stack), ex.toFailure)

        if (isReps && Cycle.follows(ex)) {
            // sem a TM não há cargas do ciclo até a pessoa dizer a dela
            if ((ex.trainingMax ?: 0.0) == 0.0) return same(reps, weight) to Decision(DecisionKind.KEEP, weight, reps, Reason.CYCLE_WITHOUT_MAX, Facts(key))
            val today = cycle()
            val top = today.sets.last()
            return today.sets to Decision(DecisionKind.KEEP, top.weight, top.reps, Reason.CYCLE, Facts(key, cycle = today))
        }
        if (ex.lockWeight) return finish(same(reps, if (ex.weight > 0) ex.weight else weight)) to null

        val target = Target(
            ex.sets, ex.reps, ex.weight, ex.repMin, ex.repMax, Equipment.step(ex.name, ex.increment, settings), linear, owned, ex.backoff != null, ex.finisher, origin,
        )
        val decision = if (isReps && auto && !Deload.isDeloadDate(settings, date)) Progression.suggest(data.workouts, key, target, date) else null
        val sets = finish(if (decision != null) same(decision.reps, decision.weight) else same(reps, settle(weight, owned)))
        // a primeira vez não tem o que explicar
        return sets to decision?.takeIf { it.reason != Reason.FIRST }
    }

    /** Séries de aquecimento com metade da carga (no assistido, metade a mais de ajuda), depois das que já há. */
    internal fun halfWarmup(ex: OpenExercise, count: Int): OpenExercise {
        if (ex.mode == Mode.CARDIO) return ex
        val work = ex.sets.firstOrNull { it.kind == SetKind.WORK }?.weight ?: 0.0
        val half = Load.easier(ex.name, work, 0.5)
        val stack = ex.owned?.stack
        val weight = if (work > 0 && !stack.isNullOrEmpty()) Load.nearest(half, stack) else Math.round(half * 2) / 2.0
        val room = Math.max(0, 20 - ex.sets.size)
        val at = ex.sets.count { it.kind == SetKind.WARMUP }
        return ex.copy(sets = ex.sets.take(at) + List(Math.min(count, room)) { TrainingSet(10, weight, SetKind.WARMUP) } + ex.sets.drop(at))
    }

    private fun top(sets: List<TrainingSet>) = Math.max(0.0, sets.filter { it.kind == SetKind.WORK }.maxOfOrNull { it.weight } ?: 0.0)

    private fun autoWarmup(ex: OpenExercise, settings: TrainingSettings): OpenExercise {
        if (!settings.autoWarmup || ex.mode != Mode.REPS || ex.perSide || Load.isAssisted(ex.name) || !Equipment.isCompound(ex.name)) return ex
        val config = Equipment.warmupConfig(ex.name, settings)
        return ex.copy(warmup = config, sets = Equipment.warmupRamp(top(ex.sets), config, ex.owned?.stack) + ex.sets)
    }

    /** Refaz a parte ainda não feita da rampa quando a carga muda. Aquecimento mexido à mão não é tocado. */
    internal fun refreshWarmup(ex: OpenExercise): OpenExercise {
        val config = ex.warmup ?: return ex
        if (ex.sets.any { it.kind == SetKind.WARMUP && !it.auto && !it.done }) return ex
        val floor = ex.sets.filter { it.kind == SetKind.WARMUP && it.done }.maxOfOrNull { it.weight } ?: 0.0
        val ramp = Equipment.warmupRamp(top(ex.sets), config, ex.owned?.stack).filter { it.weight > floor }
        val (pending, kept) = ex.sets.partition { it.kind == SetKind.WARMUP && it.auto && !it.done }
        // igual ao que já está: fica como a pessoa deixou (nota, descanso)
        if (pending.map { it.reps to it.weight } == ramp.map { it.reps to it.weight }) return ex
        val at = kept.count { it.kind == SetKind.WARMUP }
        return ex.copy(sets = kept.take(at) + ramp + kept.drop(at))
    }

    /**
     * O treino de hoje mais leve, só nas séries de trabalho ainda não feitas: uns 10% a menos de carga
     * (no assistido, a mais de ajuda; sem mais ajuda no aparelho, uma série a menos) ou uma série a menos.
     */
    fun lighten(ex: OpenExercise, kind: LightKind, settings: TrainingSettings): OpenExercise {
        if (ex.mode == Mode.CARDIO) return ex
        if (kind == LightKind.SETS) return fewerSets(ex)
        val config = Equipment.warmupConfig(ex.name, settings)
        val assisted = Load.isAssisted(ex.name)
        val stack = ex.owned?.stack
        fun lighter(kg: Double): Double {
            if (kg <= 0) return kg
            val target = Load.easier(ex.name, kg, 0.1)
            if (!stack.isNullOrEmpty()) return Load.fit(ex.name, kg, target, Intent.EASIER, stack).weight
            val step = if (config.bar == null && kg < 20) 0.5 else config.step
            if (assisted) return roundKg(Math.ceil(target / step - Load.EPS) * step)
            val base = config.bar ?: 0.0
            return roundKg(if (target <= base) Math.min(kg, base) else base + Math.floor((target - base) / step + Load.EPS) * step)
        }
        fun pending(s: TrainingSet) = s.kind == SetKind.WORK && !s.done
        val moved = ex.copy(sets = ex.sets.map { if (pending(it)) it.copy(weight = lighter(it.weight)) else it })
        if (assisted && moved.sets == ex.sets && ex.sets.any { pending(it) && it.weight > 0 }) return fewerSets(ex)
        return refreshWarmup(moved)
    }

    private fun fewerSets(ex: OpenExercise): OpenExercise {
        val i = ex.sets.indexOfLast { it.kind == SetKind.WORK && !it.done }
        if (i < 0 || ex.sets.count { it.kind == SetKind.WORK } < 2) return ex
        return ex.copy(sets = ex.sets.filterIndexed { j, _ -> j != i })
    }
}
