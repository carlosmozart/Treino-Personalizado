package com.treinopersonalizado.core.training

/** Um dia na faixa da semana. */
data class StripDay(val date: String, val day: Weekday, val trained: Boolean, val today: Boolean, val future: Boolean, val planned: Boolean, val note: String?, val moved: String?, val extras: List<String>)

sealed interface TodayCard {
    data object NoPlan : TodayCard
    data object EmptyPlan : TodayCard
    data class Training(val day: Weekday, val title: String, val focus: String, val exercises: Int, val optional: Boolean, val doneToday: Boolean, val rotation: RotationState?, val movedFrom: String?) : TodayCard
    data class Rest(val next: Upcoming?, val movedTo: String?, val rotation: Boolean) : TodayCard
}

data class Upcoming(val day: Weekday, val title: String, val inDays: Int)
/** Um dos dias seguintes; `why` diz o que o ocupa, nulo se está livre. */
data class MoveTarget(val date: String, val why: String?)

/** A agenda: que treino cai em cada dia, remarcações, treinos a mais e o cartão de hoje. */
object Schedule {
    private const val MOVE_DAYS = 6
    private const val MAX_EXTRAS = 3
    private val weekdayPrefix = Regex("^(segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)(-feira)?\\s*[:·-]\\s*", RegexOption.IGNORE_CASE)

    /** "Quarta: B: Costas" vira "B: Costas". */
    fun withoutWeekday(name: String): String = name.replace(weekdayPrefix, "").trim().ifEmpty { name.trim() }

    fun weekday(date: String): Weekday = Weekday.entries[Dates.weekday(date)]
    fun moveOn(plan: Plan, date: String, moves: Map<String, DayMove>): DayMove? = moves[date]?.takeIf { it.plan == plan.id }

    /** O treino da data, já com as remarcações; nulo é descanso. */
    fun dayOn(plan: Plan, date: String, moves: Map<String, DayMove>): Weekday? {
        val move = moveOn(plan, date, moves)
        return if (move != null) move.day else weekday(date).takeIf(plan::has)
    }

    fun targets(data: RewardData, plan: Plan, from: String): List<MoveTarget> = (1..MOVE_DAYS).map { i ->
        val date = Dates.addDays(from, i)
        MoveTarget(date, if (dayOn(plan, date, data.moves) != null || date in data.checkins) "treino" else if (date in data.notes) "nota" else null)
    }

    /** Leva o treino de um dia para um dia livre até [MOVE_DAYS] depois. Remarcar de novo não encadeia: a origem aponta para o novo dia. */
    fun move(data: RewardData, from: String, to: String, now: Moment): RewardData {
        val plan = data.plan ?: return data
        val day = dayOn(plan, from, data.moves)
        if (plan.rotation != null || from < now.today || from in data.checkins || day == null) return data
        if (targets(data, plan, from).none { it.date == to && it.why == null }) return data
        val origin = moveOn(plan, from, data.moves)?.from ?: from
        val kept = if (origin != from) data.moves - from else data.moves
        return data.copy(moves = kept + (origin to DayMove(plan.id, null, to = to)) + (to to DayMove(plan.id, day, from = origin)))
    }

    /** O treino volta para a origem, enquanto ela não passou e ele não foi feito. */
    fun undo(data: RewardData, date: String, now: Moment): RewardData {
        val move = data.moves[date] ?: return data
        val (from, to) = if (move.from != null) move.from to date else date to (move.to ?: return data)
        return if (from < now.today || to in data.checkins) data else data.copy(moves = data.moves - from - to)
    }

    private fun named(plan: Plan, day: Weekday) = plan.days[day].orEmpty().any { it.name.isNotBlank() }

    /** Os treinos a mais de uma data. Lista vazia tira a marca; data passada não muda. */
    fun setExtras(data: RewardData, date: String, days: List<Weekday>, now: Moment): RewardData {
        val plan = data.plan ?: return data
        if (date < now.today) return data
        val allowed = plan.rotation?.order?.filterNotNull() ?: Weekday.entries
        val clean = days.distinct().filter { it in allowed && named(plan, it) }.take(MAX_EXTRAS)
        if (clean.isEmpty() && date !in data.extras) return data
        return data.copy(extras = if (clean.isEmpty()) data.extras - date else data.extras + (date to DateExtra(plan.id, clean)))
    }

    fun extrasOn(data: RewardData, plan: Plan, date: String): List<Weekday> = data.extras[date]?.takeIf { it.plan == plan.id }?.days.orEmpty().filter { named(plan, it) }

    fun extraTitle(plan: Plan, day: Weekday): String {
        if (plan.rotation != null) return Rotations.title(plan, day)
        val name = Rotations.withoutOptional(plan.names[day].orEmpty()).trim()
        return name.replace(weekdayPrefix, "").trim().ifEmpty { name }.ifEmpty { plan.focus[day].orEmpty() }.ifEmpty { day.full }
    }

    private fun title(plan: Plan, day: Weekday, empty: String) = Rotations.withoutOptional(plan.names[day].orEmpty()).ifEmpty { empty }

    fun week(data: RewardData, today: String): List<StripDay> {
        val start = Dates.weekStart(today, data.training.settings.weekStart)
        val plan = data.plan
        val fixed = plan?.takeIf { it.rotation == null }
        return (0..6).map { i ->
            val date = Dates.addDays(start, i)
            val planned = fixed?.let { dayOn(it, date, data.moves) }
            val extras = plan?.let { p -> extrasOn(data, p, date).map { extraTitle(p, it) } }.orEmpty()
            StripDay(
                date, weekday(date), date in data.checkins, date == today, date > today, (planned != null && planned !in fixed.optionalDays) || extras.isNotEmpty(), data.notes[date],
                fixed?.let { moveOn(it, date, data.moves) }?.let { if (it.day != null) "in" else "out" }, extras,
            )
        }
    }

    private fun upcoming(data: RewardData, plan: Plan, today: String, untitled: (Weekday) -> String): Upcoming? = (1..7).firstNotNullOfOrNull { i ->
        dayOn(plan, Dates.addDays(today, i), data.moves)?.let { Upcoming(it, title(plan, it, untitled(it)), i) }
    }

    fun today(data: RewardData, today: String): TodayCard {
        val plan = data.plan ?: return TodayCard.NoPlan
        if (Weekday.entries.none(plan::has)) return TodayCard.EmptyPlan
        fun card(day: Weekday, title: String, rotation: RotationState?, from: String?) =
            TodayCard.Training(day, title, plan.focus[day].orEmpty(), plan.days.getValue(day).size, rotation == null && day in plan.optionalDays, today in data.checkins, rotation, from)
        Rotations.state(plan, data.workouts, today)?.let { r ->
            val name = Rotations.title(plan, r.next)
            return if (r.restToday) TodayCard.Rest(Upcoming(r.next, name, Dates.between(today, r.restUntil!!) + 1), null, true) else card(r.next, name, r, null)
        }
        val move = moveOn(plan, today, data.moves)
        dayOn(plan, today, data.moves)?.let { return card(it, title(plan, it, it.wire), null, move?.from) }
        return TodayCard.Rest(upcoming(data, plan, today) { it.wire }, move?.to, false)
    }

    /** O treino depois do de hoje, e quando. */
    fun after(data: RewardData, today: String): Pair<String, String>? {
        val plan = data.plan ?: return null
        Rotations.state(plan, data.workouts, today)?.let { r ->
            val rest = if (r.restUntil != null && r.restUntil > today) ", depois de ${if (r.restDays == 1) "1 dia" else "${r.restDays} dias"} de descanso" else ""
            return Rotations.title(plan, r.next) to "treino ${Rotations.letter(plan, r.next)} da rotação$rest"
        }
        return upcoming(data, plan, today) { it.full }?.let { it.title to if (it.inDays == 1) "amanhã" else "em ${it.inDays} dias" }
    }
}
