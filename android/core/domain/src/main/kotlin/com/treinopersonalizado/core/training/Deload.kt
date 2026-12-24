package com.treinopersonalizado.core.training

enum class DeloadReason(val wire: String) { TIME("tempo"), LOADS("cargas"), TIRED("cansaco") }

data class DeloadSuggestion(val reason: DeloadReason, val week: String, val text: String)

/** Quando oferecer uma semana mais leve. Quem marca é sempre a pessoa. */
object Deload {
    fun isDeloadDate(settings: TrainingSettings, date: String): Boolean =
        settings.deloadWeek?.takeIf { it.isNotEmpty() }?.let { date >= it && date <= Dates.addDays(it, 6) } ?: false

    /** Dia puxado: dois sinais ruins ou um no extremo. */
    fun isRough(form: DailyForm): Boolean {
        val bad = listOf(form.sleep?.let { it <= 2 }, form.energy?.let { it <= 2 }, form.soreness?.let { it >= 4 }, form.stress?.let { it >= 4 }).count { it == true }
        return bad >= 2 || form.sleep == 1 || form.energy == 1 || form.soreness == 5
    }

    /** O melhor 1RM de cada exercício em cada uma das `weeks` semanas antes desta. */
    private fun weeklyBests(workouts: List<Workout>, thisWeek: String, weeks: Int): Collection<List<Double>> {
        val out = LinkedHashMap<String, MutableList<Double>>()
        for (i in 0 until weeks) {
            val from = Dates.addDays(thisWeek, -7 * (weeks - i))
            val to = Dates.addDays(from, 6)
            for (e in Metrics.normal(workouts).filter { it.date in from..to }.flatMap { it.entries }) {
                val best = Metrics.bestOneRepMax(e)?.value ?: continue
                val row = out.getOrPut(e.key) { MutableList(weeks) { 0.0 } }
                row[i] = Math.max(row[i], best)
            }
        }
        return out.values
    }

    fun suggest(data: TrainingData, today: String): DeloadSuggestion? {
        val (workouts, _, settings) = data
        val week = Dates.weekStart(today, settings.weekStart)
        if (isDeloadDate(settings, today) || workouts.isEmpty()) return null
        val last = (workouts.filter { it.deload }.map { it.date } + listOfNotNull(settings.deloadWeek)).maxOrNull()
        // depois de um deload, pelo menos 3 semanas sem sugerir
        if (last != null && last >= Dates.addDays(week, -21)) return null

        if (settings.deloadEvery > 0) {
            val weeks = Math.floorDiv(Dates.between(Dates.weekStart(last ?: workouts.first().date, settings.weekStart), week), 7)
            if (weeks >= settings.deloadEvery) {
                return DeloadSuggestion(DeloadReason.TIME, week, "Já são $weeks semanas desde ${if (last != null) "o último deload" else "o começo"}; você pediu um deload a cada ${settings.deloadEvery}.")
            }
        }
        if (!settings.deloadSuggest) return null

        val rows = weeklyBests(workouts, week, 3).filter { row -> row.all { it > 0 } }
        val falling = rows.count { (a, b, c) -> b < a && c < b }
        if (rows.size >= 2 && falling >= (rows.size + 1) / 2) {
            return DeloadSuggestion(DeloadReason.LOADS, week, "As cargas caíram duas semanas seguidas em $falling de ${rows.size} exercícios que você mais faz.")
        }
        val recent = workouts.mapNotNull { it.form }.takeLast(3)
        val rough = recent.count(::isRough)
        return if (rough >= 2) DeloadSuggestion(DeloadReason.TIRED, week, "O check-in do dia veio puxado em $rough dos seus últimos ${recent.size} treinos.") else null
    }
}
