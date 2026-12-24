package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

internal inline fun ActiveSession.edit(index: Int, change: (SessionExercise) -> SessionExercise): ActiveSession {
    val target = exercises.getOrNull(index) ?: return this
    val changed = change(target)
    return if (changed === target) this else copy(exercises = exercises.mapIndexed { i, ex -> if (i == index) changed else ex })
}

/** Mexer nas séries e nos exercícios durante o treino. Índice que não existe não muda nada. */
object SessionEdit {
    val EFFORTS = listOf(6.0, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0)
    private const val MAX_REST = 600
    private const val MAX_SET_NOTE = 200
    private const val MAX_NOTE = 500

    private inline fun ActiveSession.editSet(index: Int, set: Int, change: (TrainingSet) -> TrainingSet) = edit(index) { ex ->
        val target = ex.sets.getOrNull(set) ?: return@edit ex
        ex.with(ex.sets.mapIndexed { i, s -> if (i == set) change(target) else s })
    }

    private fun SessionExercise.refresh() = copy(open = Opening.refreshWarmup(open))
    private fun isMain(s: TrainingSet) = s.kind == SetKind.WORK && s.technique == null && !s.backoff

    fun lock(s: ActiveSession, index: Int, on: Boolean) = s.edit(index) { ex ->
        if (ex.lockWeight == on) ex else ex.copy(lockWeight = on, open = if (on) ex.open.copy(decision = null) else ex.open)
    }

    /** Descanso do exercício só neste treino: nulo volta ao padrão, 0 é sem cronômetro. */
    fun rest(s: ActiveSession, index: Int, seconds: Int?) = s.edit(index) { it.copy(restSeconds = seconds?.coerceIn(0, MAX_REST)) }
    fun setRest(s: ActiveSession, index: Int, set: Int, seconds: Int?) = s.editSet(index, set) { it.copy(rest = seconds?.coerceIn(0, MAX_REST)) }

    fun toggle(s: ActiveSession, index: Int, set: Int, now: Long) = s.editSet(index, set) { if (it.done) it.copy(done = false, at = null) else it.copy(done = true, at = Dates.iso(now)) }

    /** Aquecimento mexido à mão deixa de acompanhar a carga; mudou a de trabalho, a rampa por fazer acompanha. */
    fun update(s: ActiveSession, index: Int, set: Int, reps: Int? = null, weight: Double? = null, kind: SetKind? = null): ActiveSession = s.edit(index) { ex ->
        val before = ex.sets.getOrNull(set) ?: return@edit ex
        val after = before.copy(reps = reps?.coerceIn(0, 999) ?: before.reps, weight = weight?.let { roundKg(it).coerceIn(0.0, 999.0) } ?: before.weight, kind = kind ?: before.kind)
        if (after == before) return@edit ex
        val out = ex.with(ex.sets.mapIndexed { i, x -> if (i == set) after.copy(auto = false) else x })
        if (after.kind == SetKind.WORK) out.refresh() else out
    }

    /** A série nova copia a última. */
    fun add(s: ActiveSession, index: Int) = s.edit(index) { ex ->
        if (ex.mode == Mode.CARDIO || ex.sets.size >= MAX_SETS) ex else ex.with(ex.sets + ex.sets.lastOrNull().let { TrainingSet(it?.reps ?: 10, it?.weight ?: 0.0) })
    }

    fun addWarmup(s: ActiveSession, index: Int) = s.edit(index) { it.copy(open = Opening.halfWarmup(it.open, 1)) }

    fun removeWarmup(s: ActiveSession, index: Int) = s.edit(index) { ex -> ex.sets.indexOfLast { it.kind == SetKind.WARMUP }.let { if (it < 0) ex else without(ex, it) } }

    /** Tirar um aquecimento da rampa desliga a rampa deste exercício. */
    private fun without(ex: SessionExercise, set: Int): SessionExercise {
        val out = ex.with(ex.sets.filterIndexed { i, _ -> i != set })
        return if (ex.sets.getOrNull(set)?.auto == true) out.copy(open = out.open.copy(warmup = null)) else out
    }

    fun remove(s: ActiveSession, index: Int, set: Int) = s.edit(index) { if (it.sets.size > 1) without(it, set) else it }

    fun toggleFailure(s: ActiveSession, index: Int, set: Int) = s.editSet(index, set) {
        if (it.kind != SetKind.WORK) it else if (it.failure) it.copy(failure = false, amrap = false) else it.copy(failure = true)
    }

    /** A técnica continua a série de trabalho anterior: sem ela, não muda nada. */
    fun toggleTechnique(s: ActiveSession, index: Int, set: Int, technique: Technique): ActiveSession {
        if (s.exercises.getOrNull(index)?.sets?.getOrNull(set - 1)?.kind != SetKind.WORK) return s
        return s.editSet(index, set) { if (it.kind != SetKind.WORK) it else it.copy(technique = technique.takeIf { t -> t != it.technique }) }
    }

    /** O mesmo valor de novo, nulo ou um fora da lista tira. */
    fun effort(s: ActiveSession, index: Int, set: Int, rpe: Double?) = s.editSet(index, set) { it.copy(rpe = rpe?.takeIf { r -> r != it.rpe && r in EFFORTS }) }

    /** "RPE 8" ou "RIR 2". */
    fun effortLabel(rpe: Double, reserve: Boolean): String {
        if (!reserve) return "RPE ${decimal(rpe)}"
        val left = 10 - rpe
        return if (left >= 4) "RIR 4+" else "RIR ${decimal(Math.round(left * 2) / 2.0)}"
    }

    fun setNote(s: ActiveSession, index: Int, set: Int, note: String) = s.editSet(index, set) { it.copy(note = ExerciseName.squeeze(note).take(MAX_SET_NOTE).ifEmpty { null }) }
    fun note(s: ActiveSession, index: Int, note: String) = s.edit(index) { it.copy(note = note.take(MAX_NOTE)) }

    /** A cópia fica logo abaixo, por fazer, sem o que foi execução. */
    fun duplicate(s: ActiveSession, index: Int, set: Int) = s.edit(index) { ex ->
        val from = ex.sets.getOrNull(set)
        if (from == null || ex.mode == Mode.CARDIO || ex.sets.size >= MAX_SETS) return@edit ex
        ex.with(ex.sets.take(set + 1) + from.copy(done = false, failure = false, amrap = false, note = null, rest = null, rpe = null, at = null) + ex.sets.drop(set + 1))
    }

    /** Desfazer uma série apagada: volta para o lugar, como estava. */
    fun insert(s: ActiveSession, index: Int, set: Int, back: TrainingSet) = s.edit(index) { ex ->
        if (ex.mode == Mode.CARDIO || ex.sets.size >= MAX_SETS) return@edit ex
        val at = set.coerceIn(0, ex.sets.size)
        ex.with(ex.sets.take(at) + back + ex.sets.drop(at))
    }

    /** Marca tudo de uma vez; o que já estava feito mantém a hora. */
    fun complete(s: ActiveSession, index: Int, done: Boolean, now: Long) = s.edit(index) { ex ->
        ex.with(ex.sets.map { if (!done) it.copy(done = false, at = null) else if (it.done) it else it.copy(done = true, at = Dates.iso(now)) }).copy(cardio = ex.cardio?.copy(done = done))
    }

    fun cardio(s: ActiveSession, index: Int, minutes: Double? = null, km: Double? = null, done: Boolean? = null, level: Int? = null) = s.edit(index) { ex ->
        val c = ex.cardio ?: return@edit ex
        ex.copy(cardio = CardioWork(
            minutes?.let { Math.round(it).toDouble().coerceIn(0.0, 600.0) } ?: c.minutes, km?.let { round1(it).coerceIn(0.0, 300.0) } ?: c.km,
            done ?: c.done, (level?.coerceIn(0, 30) ?: c.level)?.takeIf { it != 0 },
        ))
    }

    /** Soma à carga das séries por fazer; na pilha ou nos halteres, cada toque anda um degrau. A rampa é refeita, não somada. */
    fun adjust(s: ActiveSession, index: Int, delta: Double) = s.edit(index) { ex ->
        if (ex.sets.all { it.done }) return@edit ex
        val stack = ex.open.owned?.stack
        fun next(w: Double) = when {
            stack.isNullOrEmpty() -> roundKg(Math.max(0.0, w + delta))
            delta > 0 -> stack.firstOrNull { it > w + Load.EPS } ?: w
            else -> stack.lastOrNull { it < w - Load.EPS } ?: w
        }
        ex.with(ex.sets.map { if (it.done || it.auto) it else it.copy(weight = next(it.weight)) }).refresh()
    }

    /** A carga escolhida na volta de uma pausa. Back-off e drop-set por fazer acompanham na proporção. */
    fun answerPause(s: ActiveSession, index: Int, weight: Double) = s.edit(index) { ex ->
        val decision = ex.open.decision
        val pause = decision?.pause ?: return@edit ex
        // a carga de agora, que a pessoa pode já ter mudado à mão
        val from = ex.sets.firstOrNull { isMain(it) && !it.done }?.weight ?: decision.weight
        val sets = ex.sets.map {
            when {
                it.done || (it.kind == SetKind.WARMUP && it.auto) -> it
                isMain(it) -> it.copy(weight = weight)
                weight == from || from <= 0 -> it
                else -> it.copy(weight = Load.nearest(Math.round(it.weight * weight / from * 2) / 2.0, ex.open.owned?.stack))
            }
        }
        val answered = decision.copy(weight = weight, reason = Reason.PAUSE_ANSWERED, facts = decision.facts.copy(exercise = ex.name, days = pause.days), pause = null)
        ex.copy(open = ex.open.copy(sets = sets, decision = answered)).refresh()
    }

    /** Sempre fica pelo menos um. */
    fun removeExercise(s: ActiveSession, index: Int) = if (s.exercises.size <= 1 || index !in s.exercises.indices) s else s.copy(exercises = s.exercises.filterIndexed { i, _ -> i != index })

    fun form(s: ActiveSession, form: DailyForm): ActiveSession {
        fun ok(n: Int?) = n?.takeIf { it in 1..5 }
        return s.copy(form = DailyForm(ok(form.sleep), ok(form.energy), ok(form.soreness), ok(form.stress)))
    }

    /** Uma vez só por treino. */
    fun lighten(s: ActiveSession, kind: LightKind, settings: TrainingSettings) =
        if (s.light != null) s else s.copy(light = kind, exercises = s.exercises.map { it.copy(open = Opening.lighten(it.open, kind, settings)) })
}
