package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.records.ExerciseName

data class Challenge(val key: String, val title: String, val goal: String, val target: Int, val current: Int) {
    val done get() = current >= target
}

/** Desafios do mês, medidos pelo histórico da pessoa. Só o XP dos cumpridos fica gravado, uma vez por desafio. */
object Challenges {
    const val XP = 150
    private val groups = listOf("Peito", "Costas", "Ombro", "Pernas (Quadríceps)", "Pernas (Posterior/Glúteo)", "Abdômen / Core")

    private fun shift(month: String, delta: Int): String {
        val total = month.take(4).toInt() * 12 + month.drop(5).toInt() - 1 + delta
        return "${total / 12}-${(total % 12 + 1).toString().padStart(2, '0')}"
    }

    internal fun thousands(n: Long) = n.toString().reversed().chunked(3).joinToString(".").reversed()

    fun of(data: RewardData, month: String): List<Challenge> {
        fun workouts(m: String) = data.workouts.filter { it.date.startsWith("$m-") }
        val here = workouts(month)
        val before = (1..3).map { workouts(shift(month, -it)) }.filter { it.isNotEmpty() }
        fun average(of: (List<Workout>) -> Double) = if (before.isEmpty()) 0.0 else before.fold(0.0) { n, ws -> n + of(ws) } / before.size
        fun days(ws: List<Workout>) = ws.distinctBy { it.date }.size
        fun volume(ws: List<Workout>) = ws.fold(0.0) { n, w -> n + Metrics.volume(w) }
        val name = Reports.months[month.drop(5).toInt() - 1]
        val out = mutableListOf<Challenge>()
        fun add(id: String, title: String, goal: String, target: Int, current: Int) { out += Challenge("$month:$id", title, goal, target, current) }

        val days = if (before.isEmpty()) 8 else Math.round(average { days(it).toDouble() } * 1.1).toInt().coerceIn(4, 26)
        add("treinos", "Constância", "$days dias de treino em $name", days, days(here))
        val usual = average(::volume)
        if (usual > 0) {
            val kg = maxOf(1000, Math.ceil(usual * 1.05 / 500).toInt() * 500)
            add("volume", "Volume", "${thousands(kg.toLong())} kg levantados em $name", kg, Math.round(volume(here)).toInt())
        }
        // o terceiro muda a cada mês
        val third = listOf("recordes", "pesagens", "grupos")[month.drop(5).toInt() % 3]
        for (id in if (usual > 0) listOf(third) else if (third == "grupos") listOf("grupos", "recordes") else listOf(third, "grupos")) when (id) {
            "recordes" -> RecordIndex(data.workouts).let { index -> add(id, "Recordes", "3 recordes em $name", 3, here.sumOf { w -> w.entries.count { index.of(it).isNotEmpty() } }) }
            "pesagens" -> add(id, "Na balança", "4 pesagens em $name", 4, data.weighIns.count { it.date.startsWith("$month-") })
            else -> {
                val trained = here.flatMap { w -> w.entries.filter { Metrics.workSets(it).isNotEmpty() }.map { data.groups[ExerciseName.key(it.name)] } }.toSet()
                add(id, "Corpo inteiro", "Treinar os ${groups.size} grupos principais em $name", groups.size, groups.count { it in trained })
            }
        }
        return out
    }

    /** Os cumpridos neste mês e no anterior que ainda não renderam XP. */
    fun award(data: RewardData, today: String): Pair<RewardData, List<Challenge>> {
        val month = today.take(7)
        val done = (of(data, shift(month, -1)) + of(data, month)).filter { it.done && it.key !in data.game.challenges }
        if (done.isEmpty()) return data to done
        val game = data.game.copy(challenges = data.game.challenges + done.associate { it.key to XP })
        return data.copy(game = game.copy(total = game.sum())) to done
    }

    /** Meses com os três cumpridos. */
    fun perfectMonths(given: Map<String, Int>): Int = given.keys.groupBy { it.take(7) }.count { it.value.size >= 3 }

    fun daysLeft(today: String): Int = Dates.between(today, "${shift(today.take(7), 1)}-01")
}
