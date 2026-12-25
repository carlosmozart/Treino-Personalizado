package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName
import java.util.Locale

/**
 * Editar um dia do plano. O que não muda nada devolve o mesmo plano (`===`), e quem grava não carimba.
 * `isCardio` responde pelo nome.
 */
class PlanEdit(private val isCardio: (String) -> Boolean) {
    private inline fun Plan.edit(day: Weekday, change: (PlanDay) -> PlanDay): Plan {
        val before = day(day)
        val after = change(before)
        return if (after === before) this else with(day, after)
    }

    /** `sets` e `reps`: os números com que a pessoa gosta de começar. */
    fun create(name: String, id: String, sets: Int? = null, reps: Int? = null): PlanExercise {
        val cardio = isCardio(name)
        return PlanExercise(
            id, name.trim(), if (cardio) 1 else (sets ?: 3).coerceIn(1, 20), (reps ?: 10).coerceIn(1, 100), 0.0, if (cardio) Mode.CARDIO else Mode.REPS,
            minutes = if (cardio) CARDIO_MINUTES else 0.0, restSeconds = 90,
        )
    }

    fun day(plan: Plan, day: Weekday, change: (PlanDay) -> PlanDay): Plan = plan.edit(day, change)

    fun clear(plan: Plan, day: Weekday) = plan.edit(day) { if (it.exercises.isEmpty() && it.name.isEmpty() && it.focus.isEmpty()) it else PlanDay() }

    /** No fim do dia; dia cheio ou exercício sem nome não muda nada. */
    fun add(plan: Plan, day: Weekday, ex: PlanExercise) = plan.edit(day) { if (ex.name.isBlank() || it.exercises.size >= MAX_PER_DAY) it else it.copy(exercises = it.exercises + ex) }

    /** Cópia logo abaixo. */
    fun duplicate(plan: Plan, day: Weekday, id: String, newId: String) = plan.edit(day) { d ->
        val at = d.exercises.indexOfFirst { it.id == id }
        if (at < 0 || d.exercises.size >= MAX_PER_DAY) d else d.copy(exercises = d.exercises.toMutableList().apply { add(at + 1, d.exercises[at].copy(id = newId)) })
    }

    /** Desfazer a remoção: volta para a mesma posição. */
    fun insert(plan: Plan, day: Weekday, index: Int, ex: PlanExercise) = plan.edit(day) { d ->
        if (d.exercises.size >= MAX_PER_DAY || d.exercises.any { it.id == ex.id }) d
        else d.copy(exercises = d.exercises.toMutableList().apply { add(index.coerceIn(0, d.exercises.size), ex) })
    }

    fun remove(plan: Plan, day: Weekday, id: String) = plan.edit(day) { d -> if (d.exercises.none { it.id == id }) d else d.copy(exercises = d.exercises.filter { it.id != id }) }

    /** Uma posição: −1 sobe, +1 desce. */
    fun move(plan: Plan, day: Weekday, id: String, delta: Int) = plan.edit(day) { d ->
        val from = d.exercises.indexOfFirst { it.id == id }
        val to = from + delta
        if (from < 0 || to !in d.exercises.indices) d else d.copy(exercises = d.exercises.toMutableList().apply { add(to, removeAt(from)) })
    }

    fun update(plan: Plan, day: Weekday, id: String, change: (PlanExercise) -> PlanExercise) = plan.edit(day) { d -> d.copy(exercises = d.exercises.map { if (it.id == id) change(it) else it }) }

    /** Nulo volta ao padrão do app; 0 é sem cronômetro. */
    fun rest(plan: Plan, day: Weekday, id: String, seconds: Int?): Plan {
        val ex = plan.days[day].orEmpty().firstOrNull { it.id == id }
        return if (ex == null || ex.restSeconds == seconds) plan else update(plan, day, id) { it.copy(restSeconds = seconds?.coerceIn(0, MAX_REST)) }
    }

    fun toggleSuperset(plan: Plan, day: Weekday, index: Int, mark: String) = plan.edit(day) { d ->
        val marks = SessionFlow.toggleSuperset(d.exercises.map { it.superset }, index, mark)
        d.copy(exercises = d.exercises.mapIndexed { i, ex -> ex.copy(superset = marks[i]) })
    }

    /** Reserva, para trocar no treino: sem nome vazio nem repetido. */
    fun addAlternative(plan: Plan, day: Weekday, id: String, name: String): Plan {
        val clean = name.trim()
        val ex = plan.days[day].orEmpty().firstOrNull { it.id == id }
        if (ex == null || clean.isEmpty() || ex.alternatives.any { it.name.lowercase(Locale.ROOT) == clean.lowercase(Locale.ROOT) }) return plan
        return update(plan, day, id) { it.copy(alternatives = it.alternatives + Alternative(clean, if (isCardio(clean)) Mode.CARDIO else it.mode)) }
    }

    fun removeAlternative(plan: Plan, day: Weekday, id: String, index: Int) = update(plan, day, id) { ex -> ex.copy(alternatives = ex.alternatives.filterIndexed { i, _ -> i != index }) }

    /**
     * Troca por outro exercício. Fica o que é do lugar no treino (séries, repetições, descanso, superset,
     * opcional, técnicas); sai o que era do antigo: carga, trava, dica, por lado, pilha e ciclo 5/3/1. A carga
     * vem da última vez que o novo foi feito, e o antigo vira reserva.
     */
    fun swap(plan: Plan, day: Weekday, id: String, name: String, workouts: List<Workout>): Plan {
        val clean = ExerciseName.squeeze(name)
        val key = ExerciseName.key(clean)
        val ex = plan.days[day].orEmpty().firstOrNull { it.id == id }
        if (ex == null || clean.isEmpty() || key == ExerciseName.key(ex.name)) return plan
        val mode = if (isCardio(clean)) Mode.CARDIO else if (ex.mode == Mode.CARDIO) Mode.REPS else ex.mode
        val last = if (mode == Mode.REPS) Metrics.lastBefore(Metrics.normal(workouts), key, "9999-12-31") else null
        return update(plan, day, id) {
            it.copy(
                name = clean, mode = mode, weight = last?.let { s -> Metrics.bestSet(s.entry)?.weight } ?: 0.0, lockWeight = false, tip = null, perSide = false, sideRestSeconds = null, stack = null,
                follows531 = false, trainingMax = null, trainingMaxSince = null,
                minutes = if (mode == Mode.CARDIO && ex.mode != Mode.CARDIO && ex.minutes == 0.0) CARDIO_MINUTES else ex.minutes,
                alternatives = (listOf(Alternative(ex.name, ex.mode)) + ex.alternatives).distinctBy { a -> ExerciseName.key(a.name) }.filter { a -> ExerciseName.key(a.name) != key },
            )
        }
    }

    // ---------- de um treino feito ----------

    /** As séries de trabalho, a faixa das repetições e a melhor carga. Drop-set e rest-pause do fim viram a técnica. */
    fun fromEntry(e: Entry, id: String): PlanExercise {
        val ex = create(e.name, id)
        val work = Metrics.workSets(e)
        fun best(sets: List<TrainingSet>) = sets.reduceOrNull { best, s -> if (Load.beats(s, best, e.name, e.mode)) s else best }
        val top = best(work)
        return when (e.mode) {
            Mode.CARDIO -> ex.copy(mode = Mode.CARDIO, sets = 1, reps = 0, minutes = e.cardio?.minutes ?: CARDIO_MINUTES, km = e.cardio?.km ?: 0.0)
            Mode.TIME -> ex.copy(mode = Mode.TIME, sets = Math.max(1, work.size), reps = 0, seconds = top?.reps ?: 30, weight = top?.weight ?: 0.0)
            Mode.REPS -> {
                val straight = Metrics.straightSets(e)
                val main = best(straight) ?: top
                val reps = straight.map { it.reps }.filter { it > 0 }
                val range = reps.distinct().size > 1
                ex.copy(
                    mode = Mode.REPS, sets = Math.max(1, work.size), reps = main?.reps ?: 10, weight = main?.weight ?: 0.0, repMin = if (range) reps.min() else null, repMax = if (range) reps.max() else null,
                    perSide = e.perSide, warmupSets = Math.min(MAX_WARMUPS, e.sets.size - work.size), finisher = finisher(work),
                )
            }
        }
    }

    /** As séries do fim com a mesma técnica; a primeira de trabalho nunca conta. */
    private fun finisher(work: List<TrainingSet>): Finisher? {
        val technique = work.lastOrNull()?.technique ?: return null
        val n = work.drop(1).takeLastWhile { it.technique == technique }.size
        return if (n == 0) null else Finisher(technique, Math.min(MAX_FINISHER, n))
    }

    fun dayOf(w: Workout, makeId: () -> String) = PlanDay(w.dayName.orEmpty().trim().ifEmpty { "Treino" }, exercises = w.entries.take(MAX_PER_DAY).map { fromEntry(it, makeId()) })

    /** Plano novo com o treino no dia da semana em que foi feito. */
    fun planOf(w: Workout, id: String, today: String, makeId: () -> String): Plan {
        val free = "Treino livre"
        val name = w.dayName.orEmpty().trim().ifEmpty { "Meu treino" }
        val built = dayOf(w, makeId)
        return Plans.blank(id, today, if (name == free) "Meu treino" else name)
            .with(Weekday.entries[Dates.weekday(w.date)], if (built.name == free) built.copy(name = "Treino A") else built)
    }

    companion object {
        const val MAX_PER_DAY = 10
        const val MAX_WARMUPS = 5
        private const val MAX_FINISHER = 3
        private const val MAX_REST = 600
        private const val CARDIO_MINUTES = 20.0
    }
}

/** O que mudou num dia ao juntar outro plano. `filled`: estava vazio e recebeu o treino inteiro. */
data class MergedDay(val day: Weekday, val filled: Boolean, val added: Int, val skipped: Int)

/** Criar, copiar, juntar e guardar planos inteiros. */
object Plans {
    fun blank(id: String, today: String, name: String) = Plan(id, emptyMap(), name = name, createdAt = today, updatedAt = today)

    /** Do zero: na semana fixa, os dias escolhidos nascem com nome e vazios; na rotação, só dão a meta. */
    fun scratch(id: String, today: String, name: String, days: List<Weekday>, rotation: Boolean): Plan {
        val plan = blank(id, today, name.trim().take(80).ifEmpty { "Meu treino" })
        val chosen = days.distinct().sorted()
        return if (rotation) plan.copy(rotation = Rotation(emptyList(), if (chosen.isEmpty()) 3 else chosen.size))
        else chosen.foldIndexed(plan) { i, p, day -> p.with(day, PlanDay("Treino ${'A' + i}")) }
    }

    fun duplicate(plan: Plan, id: String, today: String, makeId: () -> String) = plan.copy(
        id = id, name = "Cópia de ${plan.name}", createdAt = today, updatedAt = today, days = Weekday.entries.associateWith { d -> plan.days[d].orEmpty().map { it.copy(id = makeId()) } },
    )

    /** Os treinos de `other` enchem os dias vazios; nos outros, vai para o fim o que ainda não está no dia. */
    fun merge(target: Plan, other: Plan): Pair<Plan, List<MergedDay>> {
        var plan = target
        val report = mutableListOf<MergedDay>()
        for (d in Weekday.entries) {
            val from = other.day(d)
            val day = target.day(d)
            if (from.exercises.isEmpty()) continue
            if (day.exercises.isEmpty()) {
                // o segundo treino aponta para um dia do outro plano: não vale aqui
                plan = plan.with(d, from.copy(second = null))
                report += MergedDay(d, true, from.exercises.size, 0)
                continue
            }
            val names = day.exercises.map { ExerciseName.key(it.name) }.toMutableSet()
            val ids = day.exercises.map { it.id }.toMutableSet()
            val added = mutableListOf<PlanExercise>()
            for (e in from.exercises) {
                if (day.exercises.size + added.size >= PlanEdit.MAX_PER_DAY || !names.add(ExerciseName.key(e.name))) continue
                var id = e.id
                while (!ids.add(id)) id += "-i"
                // marca própria, para não grudar num superset que já existe no dia
                added += e.copy(id = id, superset = e.superset?.ifEmpty { null }?.let { "importado-$it" })
            }
            if (added.isNotEmpty()) plan = plan.with(d, day.copy(exercises = day.exercises + added))
            report += MergedDay(d, false, added.size, from.exercises.size - added.size)
        }
        val filled = report.filter { it.filled }.map { it.day }
        val rotation = target.rotation
        return (if (rotation == null || filled.isEmpty()) plan else plan.copy(rotation = rotation.copy(order = (rotation.order + filled).take(Rotations.MAX_SLOTS)))) to report
    }

    // ---------- nos dados ----------

    /** Grava uma edição com a data dela; sem mudança, devolve os mesmos dados. */
    fun edit(data: TrainingData, id: String, today: String, change: (Plan) -> Plan): TrainingData {
        val plan = data.plans.firstOrNull { it.id == id } ?: return data
        val next = change(plan)
        return if (next === plan) data else data.copy(plans = data.plans.map { if (it.id == id) next.copy(updatedAt = today) else it })
    }

    /** O id já usado ganha um número. */
    fun add(data: TrainingData, plan: Plan, activate: Boolean): TrainingData {
        val used = data.plans.map { it.id }.toSet()
        val id = if (plan.id !in used) plan.id else generateSequence(2) { it + 1 }.map { "${plan.id}-$it" }.first { it !in used }
        return data.copy(plans = data.plans + plan.copy(id = id), activePlanId = if (activate) id else data.activePlanId)
    }

    /** O plano ativo não sai. */
    fun delete(data: TrainingData, id: String): TrainingData = if (data.activePlanId == id || data.plans.none { it.id == id }) data else data.copy(plans = data.plans.filter { it.id != id })
}
