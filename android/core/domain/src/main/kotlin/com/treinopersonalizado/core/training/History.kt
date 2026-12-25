package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.watch.Watch
import java.util.TimeZone

/** Uma atividade fora da musculação (futebol, corrida, sauna...). */
data class LoggedActivity(val id: String, val date: String, val kind: String, val minutes: Int, val note: String? = null) {
    val label get() = if (kind == OTHER && !note.isNullOrEmpty()) note else LABELS[kind] ?: "Atividade"
    val title get() = "$label · ${duration(minutes)}"
    val whenText get() = "${History.shortDate(date)}${if (!note.isNullOrEmpty() && kind != OTHER) " · $note" else ""}"

    private companion object {
        const val OTHER = "outra"
        val LABELS = mapOf(
            "corrida" to "Corrida", "caminhada" to "Caminhada", "bicicleta" to "Bicicleta", "futebol" to "Futebol", "padel" to "Padel", "natacao" to "Natação", "luta" to "Luta",
            "danca" to "Dança", "alongamento" to "Alongamento", "yoga" to "Yoga", "sauna" to "Sauna", "massagem" to "Massagem", OTHER to "Outra",
        )
        fun duration(minutes: Int): String {
            if (minutes < 60) return "$minutes min"
            val rest = minutes % 60
            return "${minutes / 60} h${if (rest == 0) "" else " ${rest.toString().padStart(2, '0')}"}"
        }
    }
}

data class HistoryMonth(val month: String, val heading: String, val workouts: List<Workout>, val activities: List<LoggedActivity>)

/** `record`: o recorde da série, em palavras; vazio se não houve. */
data class SetLine(val text: String, val warmup: Boolean, val trend: Trend?, val record: String)
data class EntryLine(val name: String, val text: String, val sets: List<SetLine>, val notes: List<String>)

/** Um dia do calendário. `label` é o que o leitor de tela fala. */
data class CalendarDay(
    val date: String, val day: Int, val future: Boolean, val today: Boolean, val workouts: List<Workout>, val activities: List<LoggedActivity>,
    val title: String, val metric: String, val activity: String, val label: String,
)

/** `back` e `forward`: se há mês para onde ir. Os dias de fora do mês vêm nulos. */
data class CalendarMonth(val month: String, val title: String, val summary: String, val back: Boolean, val forward: Boolean, val letters: List<String>, val weeks: List<List<CalendarDay?>>)

/** KT17: o que o Histórico mostra, já em texto, igual ao da página (history-view.ts). */
class History(
    private val workouts: List<Workout>, private val activities: List<LoggedActivity> = emptyList(), private val volume: VolumeOptions? = null, private val compare: Boolean = true,
    private val weekStart: WeekStart = WeekStart.MONDAY,
) {
    /** Do mês mais recente para o mais antigo. Um mês pode ter só atividades. */
    val months: List<HistoryMonth> = run {
        val done = Reports.byMonth(workouts)
        val others = activities.sortedByDescending { it.date }.groupBy { it.date.take(7) }
        (done.keys + others.keys).sortedDescending().map { month ->
            val ws = done[month].orEmpty()
            val acts = others[month].orEmpty()
            HistoryMonth(month, "${monthTitle(month)} · ${count(ws.size, "treino", "treinos")}${if (acts.isEmpty()) "" else " · ${count(acts.size, "atividade", "atividades")}"}", ws, acts)
        }
    }

    fun title(w: Workout): String = Schedule.withoutWeekday(w.dayName.orEmpty()).ifEmpty { "Treino" }

    /** "6 exercícios · 58 min · 7.250 kg". */
    fun meta(w: Workout): String {
        val kg = Metrics.volume(w, volume)
        return listOfNotNull(
            count(w.entries.size, "exercício", "exercícios"), w.durationMin?.takeIf { it != 0.0 }?.let { "${grouped(it)} min" }, w.heart?.let { "${it.avg} bpm de média" },
            if (kg != 0.0) "${grouped(kg)} kg" else null, if (w.deload) "deload" else null, if (w.light != null) "mais leve" else null,
        ).joinToString(" · ")
    }

    fun heart(w: Workout): String? = w.heart?.let { h -> "Relógio: ${Watch.text(h)} (mín. ${h.min}, ${h.count} medidas${h.origin?.takeIf { it.isNotEmpty() }?.let { ", de ${Watch.originName(it)}" }.orEmpty()})" }

    fun entries(w: Workout): List<EntryLine> = w.entries.map { EntryLine(it.name, text(it), sets(w, it), notes(it)) }

    private fun text(e: Entry) = EntryText.of(e) + minutes(e)?.let { " · $it min" }.orEmpty()

    /** Da primeira à última série marcada, mais uma. Nulo sem duas horas gravadas. */
    private fun minutes(e: Entry): Long? {
        val times = e.sets.mapNotNull { s -> s.at?.let { Dates.instant(it, UTC) } }
        return if (times.size < 2) null else Math.max(1, Math.round((times.max() - times.min()) / 60_000.0 + 1))
    }

    /** Cada série com a seta contra o treino anterior e o troféu. Vazio sem nada disso a mostrar. */
    private fun sets(w: Workout, e: Entry): List<SetLine> {
        if (e.mode == Mode.CARDIO) return emptyList()
        val trends = if (compare) SetMarks.trends(SetMarks.previous(workouts, e.key, w, e.mode), e.sets, e.mode, Load.isAssisted(e.name)) else e.sets.map { null }
        val trophies = SetMarks.all(e.sets.map { it.copy(done = true) }, SetMarks.bests(workouts, e.key, w), e.mode).first
        if (trends.all { it == null } && trophies.all { it.isEmpty() }) return emptyList()
        return e.sets.mapIndexed { i, s ->
            SetLine("${grouped(s.weight)}×${s.reps}${if (e.mode == Mode.TIME) "s" else ""}", s.kind == SetKind.WARMUP, trends[i], trophies[i].joinToString(", ") { it.label })
        }
    }

    private fun notes(e: Entry) = if (e.mode == Mode.CARDIO) emptyList() else e.sets.mapIndexedNotNull { i, s -> s.note?.takeIf { it.isNotEmpty() }?.let { "Série ${i + 1}: $it" } }

    private val workoutsByDay = workouts.groupBy { it.date }
    private val activitiesByDay = activities.groupBy { it.date }
    private val firstDay = (workoutsByDay.keys + activitiesByDay.keys).minOrNull()
    private fun lifted(ws: List<Workout>) = ws.sumOf { Metrics.volume(it, volume) }

    /** O mês em dias, cada um com o treino e o volume, ou a duração quando não há carga. */
    fun calendar(month: String, today: String): CalendarMonth {
        val first = "$month-01"
        val next = "${shiftMonth(month, 1)}-01"
        val start = Dates.weekStart(first, weekStart)
        val weeks = generateSequence(start) { Dates.addDays(it, 7) }.takeWhile { it < next }.map { week ->
            List(7) { i -> Dates.addDays(week, i).let { if (it >= first && it < next) day(it, today) else null } }
        }.toList()
        val done = weeks.flatten().flatMap { it?.workouts.orEmpty() }
        val kg = lifted(done)
        return CalendarMonth(
            month, monthTitle(month), "${count(done.size, "treino", "treinos")}${if (kg == 0.0) "" else " · ${tons(kg)}"}",
            back = month > minOf(firstDay ?: today, today).take(7), forward = month < today.take(7), letters = List(7) { letters[Dates.weekday(Dates.addDays(start, it))] }, weeks = weeks,
        )
    }

    private fun day(date: String, today: String): CalendarDay {
        val ws = workoutsByDay[date].orEmpty()
        val acts = activitiesByDay[date].orEmpty()
        val kg = lifted(ws)
        val minutes = ws.sumOf { it.durationMin ?: 0.0 }
        val title = if (ws.size > 1) "${ws.size} treinos" else ws.firstOrNull()?.let(::title).orEmpty()
        val metric = if (kg != 0.0) tons(kg) else if (minutes != 0.0) "${grouped(minutes)} min" else ""
        val said = (listOf("${dayOf(date)} de ${Reports.months[date.substring(5, 7).toInt() - 1]}", title, metric) + acts.map { it.label }).filter { it.isNotEmpty() }.joinToString(", ")
        return CalendarDay(
            date, dayOf(date), date > today, date == today, ws, acts, title, metric, if (ws.isEmpty()) acts.firstOrNull()?.label.orEmpty() else "",
            if (ws.isEmpty() && acts.isEmpty()) "$said, sem treino" else said,
        )
    }

    /** Um mês por linha, só os dias com algo, para o relatório do aparelho comparar com a página. */
    fun calendarLines(today: String): List<String> = months.filter { it.workouts.isNotEmpty() }.map { m ->
        val c = calendar(m.month, today)
        val days = c.weeks.flatMapIndexed { i, week -> week.mapIndexedNotNull { j, d -> if (d == null || d.workouts.isEmpty()) null else "$i.$j ${d.label}" } }
        (listOf(c.title, c.summary, c.letters.joinToString(""), "${if (c.back) "<" else ""}${if (c.forward) ">" else ""}") + days).joinToString(" | ")
    }

    /** Um treino por linha, sem as anotações, para o relatório do aparelho comparar com a página. */
    fun lines(): List<String> = months.flatMap { m ->
        m.workouts.map { w ->
            (listOf(m.heading, w.date, title(w), meta(w)) + entries(w).map { e ->
                (listOf(e.name, e.text) + e.sets.map { s -> "${if (s.warmup) "aq " else ""}${s.text}${s.trend?.let { " ${it.wire}" }.orEmpty()}${if (s.record.isEmpty()) "" else " (${s.record})"}" }).joinToString(" / ")
            }).joinToString(" | ")
        }
    }

    companion object {
        private val UTC = TimeZone.getTimeZone("UTC")
        private val monthNames = listOf("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")
        private val weekdays = listOf("seg", "ter", "qua", "qui", "sex", "sáb", "dom")

        /** Na ordem de [Dates.weekday]: a semana começa na segunda. */
        private val letters = listOf("S", "T", "Q", "Q", "S", "S", "D")

        fun monthTitle(month: String) = "${Reports.months[month.substring(5, 7).toInt() - 1].replaceFirstChar { it.uppercase() }} de ${month.take(4)}"

        /** "2026-12" mais ou menos alguns meses. */
        fun shiftMonth(month: String, delta: Int): String {
            val total = month.take(4).toInt() * 12 + month.substring(5, 7).toInt() - 1 + delta
            return "${Math.floorDiv(total, 12)}-${(Math.floorMod(total, 12) + 1).toString().padStart(2, '0')}"
        }

        /** "4,2 t" a partir de uma tonelada, senão "850 kg". */
        internal fun tons(kg: Double) = if (kg >= 1000) "${grouped(Math.round(kg / 100) / 10.0)} t" else "${grouped(Math.round(kg).toDouble())} kg"

        /** "2 out". */
        fun shortDate(key: String) = "${dayOf(key)} ${monthNames[key.substring(5, 7).toInt() - 1]}"
        fun dayOf(key: String) = key.substring(8, 10).toInt()
        fun weekday(key: String) = weekdays[Dates.weekday(key)]
        internal fun count(n: Int, one: String, many: String) = "$n ${if (n == 1) one else many}"

        /** Com ponto nos milhares, até duas casas: "1.000,25". */
        internal fun grouped(n: Double): String {
            val text = decimal(roundKg(n))
            val whole = text.substringBefore(',').removePrefix("-")
            return (if (text.startsWith("-")) "-" else "") + Challenges.thousands(whole.toLong()) + text.substring(text.indexOf(',').let { if (it < 0) text.length else it })
        }
    }
}
