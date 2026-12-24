package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName
import java.util.TimeZone

/** Montar o treino em andamento: do plano, livre, de um dia passado, repetido ou reaberto. `isCardio` responde pelo nome. */
class SessionStart(private val data: TrainingData, private val zone: TimeZone, private val isCardio: (String) -> Boolean) {
    private fun plan(id: String?) = data.plans.firstOrNull { it.id == id }
    private fun Plan.all() = Weekday.entries.flatMap { day -> days[day].orEmpty().map { day to it } }
    private fun modeOf(name: String) = if (isCardio(name)) Mode.CARDIO else Mode.REPS

    /** A resistência da última vez, para o cardio abrir nela. */
    private fun lastLevel(name: String, date: String) = Metrics.lastBefore(data.workouts, ExerciseName.key(name), date)?.entry?.cardio?.level?.takeIf { it != 0 }

    internal fun fromPlan(plan: Plan, day: Weekday, ex: PlanExercise, date: String): SessionExercise {
        val reps = ex.mode == Mode.REPS
        return SessionExercise(
            ex.id, Opening.exercise(data, plan, day, ex, date), optional = ex.optional, seconds = ex.seconds?.takeIf { ex.mode == Mode.TIME && it != 0 },
            repHold = ex.repHold?.takeIf { reps && it != 0 }, cardio = if (ex.mode == Mode.CARDIO) CardioWork(ex.minutes, ex.km, level = lastLevel(ex.name, date)) else null,
            restSeconds = ex.restSeconds, tip = ex.tip?.ifEmpty { null }, alternatives = ex.alternatives, superset = ex.superset?.ifEmpty { null },
            supersetRest = ex.supersetRest?.takeIf { !ex.superset.isNullOrEmpty() && it != 0 }, sideRestSeconds = ex.sideRestSeconds?.takeIf { reps && ex.perSide && it != 0 },
            lockWeight = ex.lockWeight && ex.mode != Mode.CARDIO,
        )
    }

    /** `name`: na rotação o nome não leva o dia da semana, e quem chama o diz. */
    fun open(planId: String, day: Weekday, now: Long, id: String, name: String? = null): ActiveSession? {
        val plan = plan(planId) ?: return null
        val list = plan.days[day].orEmpty().ifEmpty { return null }
        val date = Dates.keyAt(now, zone)
        return ActiveSession(id, date, Dates.iso(now), planId, day, name ?: plan.names[day].orEmpty(), list.map { fromPlan(plan, day, it, date) })
    }

    private val clock = Regex("(\\d{1,2}):(\\d{2})")

    /** Um dia passado, com a hora ("18:30") e a duração informadas; hora ilegível vira 18 h. */
    fun past(planId: String, day: Weekday, date: String, time: String, durationMin: Int, id: String, name: String? = null): ActiveSession? {
        val (h, m) = clock.matchEntire(time)?.destructured?.let { (h, m) -> Math.min(23, h.toInt()) to Math.min(59, m.toInt()) } ?: (18 to 0)
        return open(planId, day, Dates.at(date, h, zone, m), id, name)?.copy(date = date, backdatedMin = durationMin.coerceIn(1, 300))
    }

    private fun today(now: Long) = Weekday.entries[Dates.weekday(Dates.keyAt(now, zone))]

    fun free(now: Long, id: String) = ActiveSession(id, Dates.keyAt(now, zone), Dates.iso(now), "", today(now), "Treino livre", emptyList())

    /** Exercício a mais no fim do treino, com a carga da última vez. */
    fun add(s: ActiveSession, name: String): ActiveSession {
        val clean = name.trim()
        if (clean.isEmpty() || s.exercises.size >= MAX_EXERCISES) return s
        val mode = modeOf(clean)
        val ex = SessionExercise(
            "$EXTRA${s.exercises.size}-${ExerciseName.key(clean)}", Opening.free(data, clean, mode, s.date),
            cardio = if (mode == Mode.CARDIO) CardioWork(20.0, 0.0, level = lastLevel(clean, s.date)) else null,
        )
        return s.copy(exercises = s.exercises + ex)
    }

    /** Repetir hoje: os mesmos exercícios e números, nada marcado, sem o que foi execução. */
    fun repeat(w: Workout, now: Long, id: String): ActiveSession? {
        if (w.entries.isEmpty()) return null
        val plan = plan(w.planId)
        val day = w.day ?: today(now)
        val source = plan ?: plan(data.activePlanId)
        // o do próprio dia vem antes de um igual noutro dia do plano
        val planned = source?.let { p -> p.days[day].orEmpty() + p.all().map { it.second } }.orEmpty()
        val exercises = w.entries.mapIndexed { i, e ->
            val from = planned.firstOrNull { ExerciseName.key(it.name) == e.key }
            val sets = e.sets.map { TrainingSet(it.reps, it.weight, it.kind, failure = it.amrap, amrap = it.amrap, backoff = it.backoff, technique = it.technique) }
            SessionExercise(
                // com as cargas de antes não é o treino do ciclo 5/3/1: fica sem o vínculo, para não andar
                from?.takeIf { !Cycle.follows(it) }?.id ?: "repetir-$i", OpenExercise(e.name, e.mode, sets, perSide = e.perSide), e.key, cardio = cardio(e, false),
                seconds = seconds(e), restSeconds = from?.restSeconds, tip = from?.tip?.ifEmpty { null }, alternatives = from?.alternatives.orEmpty(),
                sideRestSeconds = from?.sideRestSeconds?.takeIf { e.perSide && it != 0 },
            )
        }
        return ActiveSession(id, Dates.keyAt(now, zone), Dates.iso(now), plan?.id.orEmpty(), day, w.dayName.orEmpty().ifEmpty { "Treino repetido" }, exercises)
    }

    private fun seconds(e: Entry) = if (e.mode == Mode.TIME) e.sets.firstOrNull()?.reps else null
    private fun cardio(e: Entry, done: Boolean) =
        if (e.mode == Mode.CARDIO) CardioWork(e.cardio?.minutes ?: 20.0, e.cardio?.km ?: 0.0, done, e.cardio?.level?.takeIf { it != 0 }) else null

    /**
     * Reabre um treino salvo com o mesmo id, tudo marcado, e com o que faltou do plano por fazer. O tempo
     * parado entre o fim salvo e agora conta como pausa.
     */
    fun reopen(w: Workout, now: Long): ActiveSession? {
        val started = w.startedAt
        if (w.entries.isEmpty() || started.isNullOrEmpty()) return null
        val plan = plan(w.planId)
        val planned = plan?.all().orEmpty()
        val exercises = w.entries.mapIndexed { i, e ->
            val fromDay = e.slotDay ?: w.day
            val linked = if (e.slot.isNullOrEmpty() || fromDay == null) null else plan(e.slotPlan ?: w.planId)?.days?.get(fromDay)?.firstOrNull { it.id == e.slot }
            val from = linked ?: planned.firstOrNull { ExerciseName.key(it.second.name) == e.key }?.second
            val done = e.sets.map { it.copy(done = true, auto = false, rest = null) }
            val work = done.filter { it.kind == SetKind.WORK }
            // as séries do plano que não foram feitas voltam, desmarcadas
            val missing = if (from == null || e.mode == Mode.CARDIO || work.isEmpty()) 0 else Math.max(0, Math.min(MAX_SETS, from.sets) - work.size)
            SessionExercise(
                if (e.added) "$EXTRA$i-${e.key}" else from?.id ?: "reaberto-$i",
                OpenExercise(e.name, e.mode, done + List(missing) { TrainingSet(work.last().reps, work.last().weight) }, perSide = e.perSide), e.key,
                cardio = cardio(e, true), seconds = seconds(e), repHold = from?.repHold?.takeIf { e.mode == Mode.REPS && it != 0 }, note = e.note.orEmpty(), restSeconds = from?.restSeconds,
                alternatives = from?.alternatives.orEmpty(), fromDay = e.slotDay.takeIf { linked != null }, fromPlan = e.slotPlan.takeIf { linked != null },
            )
        }.toMutableList()
        // e os exercícios que ficaram sem nenhuma série, no fim
        for (name in w.skipped) {
            val key = ExerciseName.key(name)
            val (day, ex) = planned.firstOrNull { ExerciseName.key(it.second.name) == key } ?: continue
            if (exercises.none { it.key == key }) exercises += fromPlan(plan!!, day, ex, w.date)
        }
        val ended = Dates.instant(w.endedAt ?: started, zone) ?: now
        return ActiveSession(
            w.id, w.date, started, w.planId.orEmpty(), w.day ?: today(now), w.dayName ?: "Treino", exercises, form = w.form, light = w.light, pausedMs = Math.max(0, now - ended),
            lastActivityAt = Dates.iso(now), joined = exercises.mapNotNull { e -> e.fromDay?.let { joinKey(e.fromPlan ?: w.planId.orEmpty(), it) } }.distinct(), watchReminded = true,
        )
    }

    private val weekday = Regex("^(segunda|terça|quarta|quinta|sexta|sábado|domingo)(-feira)?:\\s*", RegexOption.IGNORE_CASE)

    /** Junta outro dia, deste plano ou de outro, no fim do treino. O que já está nele fica de fora. */
    fun join(s: ActiveSession, day: Weekday, planId: String = s.planId): ActiveSession {
        val plan = plan(planId) ?: return s
        val other = planId != s.planId
        val mark = joinKey(planId, day)
        if (s.planId.isEmpty() || (!other && day == s.day) || mark in s.joined) return s
        val have = s.exercises.map { it.key }.toSet()
        val added = plan.days[day].orEmpty().filter { ExerciseName.key(it.name) !in have }.map { p ->
            fromPlan(plan, day, p, s.date).let { ex -> ex.copy(fromDay = day, fromPlan = planId.takeIf { other }, superset = ex.superset?.let { "$mark-$it" }) }
        }
        if (added.isEmpty() || s.exercises.size + added.size > MAX_EXERCISES) return s
        val extra = plan.names[day].orEmpty().replace(weekday, "").trim().ifEmpty { "outro treino" }
        return s.copy(exercises = s.exercises + added, joined = s.joined + mark, dayName = "${s.dayName} + $extra")
    }

    private fun joinKey(planId: String, day: Weekday) = "$planId:${day.wire}"

    /** Põe no começo o que ficou para trás da última vez. */
    fun leftovers(s: ActiveSession, names: List<String>): ActiveSession {
        val have = s.exercises.map { it.key }.toMutableSet()
        val plan = plan(s.planId)
        val added = mutableListOf<SessionExercise>()
        for (name in names) {
            val key = ExerciseName.key(name)
            if (key.isEmpty() || !have.add(key)) continue
            val slot = "sobra-${added.size}-$key"
            val planned = plan?.all()?.firstOrNull { ExerciseName.key(it.second.name) == key }
            added += if (planned != null) fromPlan(plan, planned.first, planned.second, s.date).copy(slotId = slot)
            // sem plano, abre sem a rampa e sem os halteres da pessoa, como sempre foi
            else modeOf(name).let { mode ->
                SessionExercise(slot, OpenExercise(name, mode, Opening.free(data, name, mode, s.date).sets.filter { !it.auto }), key, cardio = if (mode == Mode.CARDIO) CardioWork(20.0, 0.0) else null)
            }
        }
        if (added.isEmpty() || s.exercises.size + added.size > MAX_EXERCISES) return s
        return s.copy(exercises = added + s.exercises)
    }

    /** Troca pela reserva, por outro nome ou de volta ao original. O plano não muda, e as séries são refeitas pelo histórico do novo. */
    fun swap(s: ActiveSession, index: Int, name: String): ActiveSession = s.edit(index) { ex ->
        val key = ExerciseName.key(name)
        val original = ex.swappedFrom ?: ex.name
        val back = key == ExerciseName.key(original)
        if (name.isBlank() || key == ex.key) return@edit ex
        val plan = plan(ex.fromPlan ?: s.planId)
        val day = ex.fromDay ?: s.day
        val planned = plan?.days?.get(day)?.firstOrNull { it.id == ex.slotId }
        if (back && planned != null) {
            return@edit fromPlan(plan, day, planned, s.date).copy(note = ex.note, superset = ex.superset, fromDay = ex.fromDay, fromPlan = ex.fromPlan)
        }
        val clean = name.trim()
        val mode = if (back) ex.mode else ex.alternatives.firstOrNull { ExerciseName.key(it.name) == key }?.mode
            ?: if (isCardio(name)) Mode.CARDIO else if (ex.mode == Mode.CARDIO) Mode.REPS else ex.mode
        // do plano ficam só as séries, a faixa e as técnicas: carga, pilha e ciclo 5/3/1 são do outro exercício
        val open = if (planned != null && mode == planned.mode) Opening.substitute(data, planned, clean, plan.linear, s.date) else Opening.free(data, clean, mode, s.date)
        SessionExercise(
            ex.slotId, open, key, ex.optional, note = ex.note, alternatives = ex.alternatives, swappedFrom = original, restSeconds = ex.restSeconds, tip = ex.tip,
            superset = ex.superset, supersetRest = ex.supersetRest, fromDay = ex.fromDay, fromPlan = ex.fromPlan,
            cardio = if (mode == Mode.CARDIO) CardioWork(planned?.minutes?.takeIf { it != 0.0 } ?: 20.0, 0.0) else null,
        )
    }

    companion object {
        /** Começo do `slotId` de um exercício acrescentado no treino. */
        const val EXTRA = "extra-"
        private const val REOPEN_MS = 12 * 3_600_000L

        /** Só o que o app salvou sozinho, no dia dele ou até 12 horas depois do fim. */
        fun canReopen(w: Workout, now: Moment): Boolean {
            val started = w.startedAt
            if (!w.autoFinished || started.isNullOrEmpty() || w.entries.isEmpty()) return false
            if (w.date == now.today) return true
            val since = now.ms - (Dates.instant(w.endedAt ?: started, now.zone) ?: return false)
            return since in 0 until REOPEN_MS
        }
    }
}
