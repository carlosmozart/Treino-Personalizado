package com.treinopersonalizado.core.training

data class Totals(val workouts: Int, val thisMonth: Int, val weight30d: Double?)
/** `level`: 0 nada, 1 presença sem séries, 2 treino, 3 treino forte. */
data class HeatCell(val date: String, val level: Int, val future: Boolean)
data class GroupSets(val group: String, val sets: Int)
data class WeekVolume(val start: String, val end: String, val volume: Long, val workouts: Int)
enum class SetStatus(val text: String) { MISSING("falta"), IN_RANGE("na faixa"), ABOVE("acima") }
/** `missing`: séries que faltam para o mínimo. */
data class GroupWeek(val group: String, val sets: Int, val min: Int, val max: Int, val status: SetStatus) { val missing get() = Math.max(0, min - sets) }
data class Recap(val monthly: Boolean, val from: String, val to: String, val label: String, val workouts: Int, val days: Int, val volume: Long, val records: Int, val topGroup: String?)

/** O que Início e Progresso mostram, calculado na hora a partir dos treinos. */
object Reports {
    internal val months = listOf("janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro")
    private val short = listOf("jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez.")
    private val targets = mapOf(
        "Peito" to SetRange(10.0, 20.0), "Costas" to SetRange(10.0, 20.0), "Ombro" to SetRange(8.0, 16.0), "Bíceps" to SetRange(6.0, 14.0), "Tríceps" to SetRange(6.0, 14.0),
        "Pernas (Quadríceps)" to SetRange(10.0, 20.0), "Pernas (Posterior/Glúteo)" to SetRange(10.0, 20.0), "Panturrilha" to SetRange(6.0, 12.0), "Abdômen / Core" to SetRange(6.0, 15.0),
    )
    /** Os resumos aparecem nos primeiros dias da semana ou do mês seguinte. */
    private const val RECAP_DAYS = 3

    private fun weekStart(data: QueryData, date: String) = Dates.weekStart(date, data.training.settings.weekStart)

    fun totals(data: QueryData, today: String): Totals {
        val recent = Dates.addDays(today, -30).let { since -> data.weighIns.filter { it.date >= since } }
        return Totals(data.workouts.size, data.checkins.count { it.startsWith(today.take(7)) }, if (recent.size < 2) null else round1(recent.last().weight - recent.first().weight))
    }

    /** Semanas até a atual, cada uma com sete dias. */
    fun heatmap(data: QueryData, today: String, weeks: Int = 26): List<List<HeatCell>> {
        val sets = HashMap<String, Int>()
        for (w in data.workouts) sets[w.date] = (sets[w.date] ?: 0) + w.entries.sumOf { Metrics.workSets(it).size + if (it.cardio != null) 3 else 0 }
        val start = Dates.addDays(weekStart(data, today), -7 * (weeks - 1))
        return List(weeks) { week ->
            List(7) { day ->
                val date = Dates.addDays(start, week * 7 + day)
                val n = sets[date] ?: 0
                HeatCell(date, if (n >= 20) 3 else if (n > 0) 2 else if (date in data.checkins) 1 else 0, date > today)
            }
        }
    }

    /** Séries de trabalho por grupo, na ordem em que aparecem. */
    private fun setsByGroup(data: QueryData, workouts: List<Workout>): Map<String, Int> {
        val out = LinkedHashMap<String, Int>()
        for (w in workouts) for (e in w.entries) {
            val group = data.groupOf(e.name)?.takeIf { it != Groups.CARDIO } ?: continue
            out[group] = (out[group] ?: 0) + Metrics.workSets(e).size
        }
        return out
    }

    /** Maior primeiro. */
    fun muscleBalance(data: QueryData, today: String, days: Int = 30): List<GroupSets> {
        val since = Dates.addDays(today, -days)
        return setsByGroup(data, data.workouts.filter { it.date >= since }).filterValues { it > 0 }.map { GroupSets(it.key, it.value) }.sortedByDescending { it.sets }
    }

    fun untrained(data: QueryData, today: String, days: Int = 30): List<String> = Groups.STRENGTH - muscleBalance(data, today, days).map { it.group }.toSet()

    private fun volume(data: QueryData, workouts: List<Workout>): Double = workouts.fold(0.0) { n, w -> n + Metrics.volume(w, data.volume) }

    /** Da semana mais antiga à atual. */
    fun weeklyVolume(data: QueryData, today: String, weeks: Int = 8): List<WeekVolume> {
        val current = weekStart(data, today)
        return List(weeks) { i ->
            val start = Dates.addDays(current, -7 * (weeks - 1 - i))
            val end = Dates.addDays(start, 6)
            val inside = data.workouts.filter { it.date in start..end }
            WeekVolume(start, end, Math.round(volume(data, inside)), inside.size)
        }
    }

    /** Do mês mais novo ao mais antigo. */
    fun byMonth(workouts: List<Workout>): Map<String, List<Workout>> =
        workouts.sortedByDescending { it.date + (it.startedAt ?: "") }.groupBy { it.date.take(7) }

    /** As séries da semana atual por grupo, contra a faixa da pessoa ou a padrão (0 a 40, mínimo ≤ máximo). */
    fun weeklySets(data: QueryData, today: String): List<GroupWeek> {
        val start = weekStart(data, today)
        val end = Dates.addDays(start, 6)
        val totals = setsByGroup(data, data.workouts.filter { it.date in start..end })
        return Groups.STRENGTH.map { group ->
            val range = data.setTargets[group] ?: targets.getValue(group)
            val min = Math.round(range.min).toInt().coerceIn(0, 40)
            val max = Math.min(40, Math.max(min, Math.round(range.max).toInt()))
            val sets = totals[group] ?: 0
            GroupWeek(group, sets, min, max, if (sets < min) SetStatus.MISSING else if (sets > max) SetStatus.ABOVE else SetStatus.IN_RANGE)
        }
    }

    /** O grupo com mais espaço até o mínimo; nulo se todos chegaram. */
    fun mostRoom(weeks: List<GroupWeek>): GroupWeek? =
        weeks.filter { it.missing > 0 }.sortedWith(compareByDescending<GroupWeek> { it.missing }.thenBy { it.sets }).firstOrNull()

    private fun monthOf(date: String) = date.substring(5, 7).toInt() - 1
    private fun dayOf(date: String) = date.substring(8, 10).toInt()

    private fun recap(data: QueryData, records: RecordIndex, monthly: Boolean, from: String, to: String, label: String): Recap? {
        val inside = data.workouts.filter { it.date in from..to }
        if (inside.isEmpty()) return null
        return Recap(
            monthly, from, to, label, inside.size, inside.distinctBy { it.date }.size, Math.round(volume(data, inside)),
            inside.sumOf { w -> w.entries.count { records.of(it).isNotEmpty() } }, setsByGroup(data, inside).maxByOrNull { it.value }?.key,
        )
    }

    /** O resumo da semana e o do mês que acabaram. Sem treino no período, nada. */
    fun recaps(data: QueryData, today: String): List<Recap> {
        val records = RecordIndex(data.workouts)
        val week = weekStart(data, today)
        val out = mutableListOf<Recap?>()
        if (today < Dates.addDays(week, RECAP_DAYS)) {
            val from = Dates.addDays(week, -7)
            val to = Dates.addDays(week, -1)
            val (a, b) = short[monthOf(from)] to short[monthOf(to)]
            out += recap(data, records, false, from, to, if (a == b) "${dayOf(from)} a ${dayOf(to)} de $b" else "${dayOf(from)} de $a a ${dayOf(to)} de $b")
        }
        if (dayOf(today) <= RECAP_DAYS) {
            val to = Dates.addDays(today, -dayOf(today))
            out += recap(data, records, true, "${to.take(7)}-01", to, months[monthOf(to)])
        }
        return out.filterNotNull()
    }
}
