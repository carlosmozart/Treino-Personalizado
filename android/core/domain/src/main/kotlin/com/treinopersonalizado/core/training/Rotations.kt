package com.treinopersonalizado.core.training

import java.util.Locale

/** Onde a pessoa está na volta. */
data class RotationState(
    /** Treinos distintos, na ordem das letras. */
    val order: List<Weekday>, val slots: List<Weekday?>, val next: Weekday, val nextIndex: Int, val done: Int, val total: Int, val last: Weekday?,
    /** Descansos entre o último treino e o próximo, e o último dia deles. */
    val restDays: Int, val restUntil: String?, val restToday: Boolean,
)

/** Rotação de treinos A/B/C. As regras estão em docs/dev/rotacao.md. */
object Rotations {
    const val MAX_SLOTS = 14
    private const val LETTERS = "ABCDEFG"
    private val optional = Regex("[\\s\\u00A0]*\\(opcional\\)[\\s\\u00A0]*$", RegexOption.IGNORE_CASE)

    internal fun withoutOptional(name: String) = name.replace(optional, "")

    /** A volta que vale: a salva, sem os treinos que ficaram vazios, e no fim os que não estão nela. */
    fun slots(plan: Plan): List<Weekday?> {
        val saved = plan.rotation?.order.orEmpty().filter { it == null || plan.has(it) }
        val all = saved + Weekday.entries.filter { plan.has(it) && it !in saved }
        return all.take(MAX_SLOTS).takeIf { slots -> slots.any { it != null } } ?: Weekday.entries.filter(plan::has)
    }

    fun order(plan: Plan): List<Weekday> = slots(plan).filterNotNull().distinct()
    fun letter(plan: Plan, day: Weekday): String = order(plan).indexOf(day).let { if (it < 0) "" else LETTERS[it].toString() }

    /** O nome sem o dia da semana e sem "(opcional)"; sem nome, "Treino B". */
    fun title(plan: Plan, day: Weekday): String =
        withoutOptional(plan.names[day].orEmpty().replace(Regex("^${day.full}:[\\s\\u00A0]*", RegexOption.IGNORE_CASE), "")).trim().ifEmpty { "Treino ${letter(plan, day)}" }

    private fun startOf(w: Workout) = w.startedAt ?: "${w.date}T00:00:00"

    fun state(plan: Plan, workouts: List<Workout>, today: String? = null): RotationState? {
        val rotation = plan.rotation ?: return null
        val slots = slots(plan).ifEmpty { return null }
        val order = slots.filterNotNull().distinct()
        val counted = workouts
            .filter { w -> w.planId == plan.id && w.day in order && !(!rotation.restartAt.isNullOrEmpty() && startOf(w) < rotation.restartAt) }
            .sortedWith(compareBy(::startOf, Workout::id))
        // cada treino ocupa o primeiro lugar com o mesmo treino depois do anterior
        var at = (rotation.startIndex ?: 0) % slots.size - 1
        for (w in counted) at = slots.indices.map { (at + 1 + it) % slots.size }.first { slots[it] == w.day }
        val last = counted.lastOrNull()
        var next = (at + 1) % slots.size
        var rest = 0
        while (rest < slots.size && slots[next] == null) {
            rest++
            next = (next + 1) % slots.size
        }
        if (rest == slots.size) return null
        // antes do primeiro treino, o descanso do começo da volta não segura ninguém
        if (last == null) rest = 0
        val until = last?.takeIf { rest > 0 }?.let { Dates.addDays(it.date, rest) }
        return RotationState(
            order, slots, slots[next]!!, next, slots.take(next).count { it != null }, slots.count { it != null }, last?.day, rest, until,
            today != null && last != null && until != null && today > last.date && today <= until,
        )
    }

    /** A maior sequência de descansos, contando a virada da volta. */
    fun longestRest(plan: Plan): Int {
        val slots = slots(plan)
        var best = 0
        var run = 0
        for (s in slots + slots) {
            run = if (s == null) run + 1 else 0
            best = maxOf(best, run)
        }
        return minOf(best, slots.size)
    }

    /** Folga seguida que não quebra a sequência. */
    fun maxGap(perWeek: Int, restRun: Int): Int = perWeek.coerceIn(1, 7).let { n -> maxOf(1, (7 - n + n - 1) / n, restRun) }

    // ---------- edição: sem mudança, devolve o mesmo plano ----------

    private fun Plan.with(order: List<Weekday?>, start: Int?, restartAt: String? = rotation!!.restartAt) = copy(rotation = rotation!!.copy(order = order, startIndex = start?.takeIf { it != 0 }, restartAt = restartAt))

    fun move(plan: Plan, index: Int, delta: Int): Plan {
        val at = (plan.rotation ?: return plan).startIndex
        val slots = slots(plan).toMutableList()
        val to = index + delta
        if (index !in slots.indices || to !in slots.indices) return plan
        slots[index] = slots[to].also { slots[to] = slots[index] }
        return plan.with(slots, if (at == index) to else if (at == to) index else at)
    }

    fun add(plan: Plan, slot: Weekday?): Plan {
        val rotation = plan.rotation ?: return plan
        val slots = slots(plan)
        return if (slots.isEmpty() || slots.size >= MAX_SLOTS || (slot != null && !plan.has(slot))) plan else plan.copy(rotation = rotation.copy(order = slots + slot))
    }

    /** Um treino só sai se aparecer outra vez na volta. */
    fun canRemove(plan: Plan, index: Int): Boolean = slots(plan).let { all -> index in all.indices && (all[index] == null || all.count { it == all[index] } > 1) }

    fun remove(plan: Plan, index: Int): Plan {
        val at = (plan.rotation ?: return plan).startIndex
        if (!canRemove(plan, index)) return plan
        return plan.with(slots(plan).filterIndexed { i, _ -> i != index }, if (at != null && at > index) at - 1 else at)
    }

    /** A pessoa corrigiu o próximo treino: a volta segue daqui, e o histórico fica como está. */
    fun setNext(plan: Plan, index: Int, now: Long): Plan =
        if (plan.rotation == null || slots(plan).getOrNull(index) == null) plan else plan.with(slots(plan), index, Dates.iso(now))

    fun restart(plan: Plan, now: Long): Plan = plan.rotation?.let { plan.with(it.order, null, Dates.iso(now)) } ?: plan
    fun perWeek(plan: Plan, n: Int): Plan = plan.rotation?.let { plan.copy(rotation = it.copy(perWeek = n.coerceIn(1, 7))) } ?: plan

    /** Começa pela ordem da semana, com a meta igual ao número de treinos obrigatórios. */
    fun enable(plan: Plan): Plan {
        if (plan.rotation != null) return plan
        val order = Weekday.entries.filter(plan::has)
        val required = order.count { it !in plan.optionalDays }
        return plan.copy(rotation = Rotation(order, (if (required > 0) required else order.size).coerceIn(1, 7)))
    }

    fun disable(plan: Plan): Plan = if (plan.rotation == null) plan else plan.copy(rotation = null)

    /** Tira os dias que repetem o treino de um anterior (A, B, A na semana), senão a volta o teria duas vezes. */
    fun withoutRepeats(plan: Plan): Plan {
        val seen = mutableSetOf<List<String>>()
        return Weekday.entries.filter(plan::has).fold(plan.copy()) { p, day ->
            if (seen.add(plan.days.getValue(day).map { it.name.trim().lowercase(Locale.ROOT) })) p else p.with(day, PlanDay())
        }
    }
}
