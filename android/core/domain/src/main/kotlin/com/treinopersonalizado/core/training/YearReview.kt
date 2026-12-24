package com.treinopersonalizado.core.training

data class Signature(val name: String, val sessions: Int, val sets: Int, val group: String?)
data class TopRecord(val name: String, val weight: Double, val reps: Int)
data class WeightChange(val from: Double, val to: Double, val change: Double)
data class Personality(val title: String, val text: String)

/** A retrospectiva de um ano. A maior sequência fica de fora: é das recompensas (KT15.4). */
data class YearReview(
    val year: Int, val workouts: Int, val days: Int, val hours: Long, val tons: Double, val tonsLike: String?, val signature: Signature?, val records: Int,
    val biggestRecord: TopRecord?, val favoriteWeekday: String?, val favoritePart: String?, val bestMonth: Pair<String, Int>?, val weight: WeightChange?, val personality: Personality,
) {
    companion object {
        private val weekdays = listOf("segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo")
        private const val WEEK_MS = 7 * 86_400_000.0

        fun years(workouts: List<Workout>): List<Int> = workouts.map { it.date.take(4).toInt() }.distinct().sortedDescending()

        /** Carros populares, elefantes ou baleias-azuis. */
        fun tonsLike(tons: Double): String? {
            fun count(each: Int, one: String, many: String) = Math.round(tons / each).let { if (it == 1L) "1 $one" else "$it $many" }
            return when {
                tons < 1 -> null
                tons >= 150 -> count(150, "baleia-azul", "baleias-azuis")
                tons >= 6 -> count(6, "elefante", "elefantes")
                else -> count(1, "carro popular", "carros populares")
            }
        }

        private fun partOf(w: Workout, now: Moment): String? {
            val hour = w.startedAt?.takeIf { it.isNotEmpty() }?.let { Dates.instant(it, now.zone) }?.let { Dates.hourAt(it, now.zone) } ?: return null
            return if (hour < 5) "madrugada" else if (hour < 12) "manhã" else if (hour < 18) "tarde" else "noite"
        }

        /** O mais comum; no empate, o que apareceu primeiro. */
        private fun <T : Any> most(items: List<T>): Pair<T, Int>? = items.groupingBy { it }.eachCount().maxByOrNull { it.value }?.toPair()

        private fun personality(part: String?, records: Int, legShare: Double, weekShare: Double): Personality = when {
            weekShare >= 0.75 -> Personality("Constância é o seu sobrenome", "Você treinou em quase todas as semanas do ano. É assim que o resultado vem.")
            part == "manhã" -> Personality("Turma do primeiro raio", "A maioria dos seus treinos foi de manhã: o dia já começa vencido.")
            part == "noite" || part == "madrugada" -> Personality("Coruja da academia", "Seus treinos preferidos foram à noite, quando o resto já foi dormir.")
            legShare >= 0.3 -> Personality("Dia de perna é sagrado", "Perna foi o que você mais treinou. O resto do mundo pula; você não.")
            records >= 10 -> Personality("Colecionador de recordes", "Foram $records recordes no ano. A barra que se cuide.")
            else -> Personality("Em construção", "Cada treino somou. O próximo ano começa daqui.")
        }

        fun of(data: QueryData, year: Int, now: Moment): YearReview {
            val prefix = "$year-"
            val inYear = data.workouts.filter { it.date.startsWith(prefix) }
            val tons = round1(inYear.fold(0.0) { n, w -> n + Metrics.volume(w, data.volume) } / 1000)

            val byExercise = LinkedHashMap<String, Signature>()
            var allSets = 0
            var legSets = 0
            var records = 0
            var biggest: TopRecord? = null
            val index = RecordIndex(data.workouts)
            for (w in inYear) for (e in w.entries) {
                val sets = if (e.mode == Mode.CARDIO) 1 else Metrics.workSets(e).size
                val before = byExercise[e.key]
                byExercise[e.key] = Signature(e.name, (before?.sessions ?: 0) + 1, (before?.sets ?: 0) + sets, data.groupOf(e.name))
                allSets += sets
                if (data.groupOf(e.name)?.startsWith("Pernas") == true) legSets += sets
                val kinds = index.of(e)
                if (kinds.isEmpty()) continue
                records++
                val top = Metrics.bestSet(e) ?: continue
                if (e.mode == Mode.REPS && RecordKind.WEIGHT in kinds && top.weight > (biggest?.weight ?: Double.NEGATIVE_INFINITY)) biggest = TopRecord(e.name, top.weight, top.reps)
            }

            val first = "$year-01-01"
            val part = most(inYear.mapNotNull { partOf(it, now) })?.first
            val weeks = inYear.map { Dates.between(first, it.date) / 7 }.distinct().size
            // as semanas do ano até hoje, ou o ano inteiro, se já passou
            val start = Dates.at(first, 0, now.zone)
            val end = Math.min(now.ms, Dates.at("${year + 1}-01-01", 0, now.zone))
            val weeksSoFar = Math.max(1.0, Math.ceil((end - start) / WEEK_MS))
            val weighIns = data.weighIns.filter { it.date.startsWith(prefix) }.sortedBy { it.date }

            return YearReview(
                year, inYear.size, inYear.distinctBy { it.date }.size, Math.round(inYear.fold(0.0) { n, w -> n + (w.durationMin ?: 0.0) } / 60), tons, tonsLike(tons),
                byExercise.values.sortedWith(compareByDescending<Signature> { it.sessions }.thenByDescending { it.sets }).firstOrNull(), records, biggest,
                most(inYear.map { weekdays[Dates.weekday(it.date)] })?.first, part, most(inYear.map { Reports.months[it.date.substring(5, 7).toInt() - 1] }),
                if (weighIns.size < 2) null else WeightChange(weighIns.first().weight, weighIns.last().weight, round1(weighIns.last().weight - weighIns.first().weight)),
                personality(part, records, if (allSets > 0) legSets.toDouble() / allSets else 0.0, Math.min(1.0, weeks / weeksSoFar)),
            )
        }
    }
}
