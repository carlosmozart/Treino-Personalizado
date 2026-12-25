package com.treinopersonalizado.core.training

import com.treinopersonalizado.core.watch.Watch
import java.util.TimeZone

/** Uma atividade fora da musculação (futebol, corrida, sauna...). */
data class LoggedActivity(val id: String, val date: String, val kind: String, val minutes: Int, val note: String? = null) {
    private val label get() = if (kind == OTHER && !note.isNullOrEmpty()) note else LABELS[kind] ?: "Atividade"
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

/** KT17: o que o Histórico mostra, já em texto, igual ao da página (history-view.ts). */
class History(private val workouts: List<Workout>, activities: List<LoggedActivity> = emptyList(), private val volume: VolumeOptions? = null, private val compare: Boolean = true) {
    /** Do mês mais recente para o mais antigo. Um mês pode ter só atividades. */
    val months: List<HistoryMonth> = run {
        val done = Reports.byMonth(workouts)
        val others = activities.sortedByDescending { it.date }.groupBy { it.date.take(7) }
        (done.keys + others.keys).sortedDescending().map { month ->
            val ws = done[month].orEmpty()
            val acts = others[month].orEmpty()
            val name = Reports.months[month.substring(5, 7).toInt() - 1].replaceFirstChar { it.uppercase() }
            HistoryMonth(month, "$name de ${month.take(4)} · ${count(ws.size, "treino", "treinos")}${if (acts.isEmpty()) "" else " · ${count(acts.size, "atividade", "atividades")}"}", ws, acts)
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
        private val short = listOf("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")
        private val weekdays = listOf("seg", "ter", "qua", "qui", "sex", "sáb", "dom")

        /** "2 out". */
        fun shortDate(key: String) = "${dayOf(key)} ${short[key.substring(5, 7).toInt() - 1]}"
        fun dayOf(key: String) = key.substring(8, 10).toInt()
        fun weekday(key: String) = weekdays[Dates.weekday(key)]
        private fun count(n: Int, one: String, many: String) = "$n ${if (n == 1) one else many}"

        /** Com ponto nos milhares, até duas casas: "1.000,25". */
        internal fun grouped(n: Double): String {
            val text = decimal(roundKg(n))
            val whole = text.substringBefore(',').removePrefix("-")
            return (if (text.startsWith("-")) "-" else "") + Challenges.thousands(whole.toLong()) + text.substring(text.indexOf(',').let { if (it < 0) text.length else it })
        }
    }
}
