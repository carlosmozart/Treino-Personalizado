package com.treinopersonalizado.core.protocol

import com.treinopersonalizado.core.records.ExerciseName
import com.treinopersonalizado.core.training.Dates
import com.treinopersonalizado.core.training.decimal
import com.treinopersonalizado.core.training.roundKg
import java.util.Locale

data class DatedValue(val date: String, val value: Double)
data class ExamMarker(val name: String, val unit: String, val last: DatedValue, val previous: DatedValue?)
data class ExamSchedule(val last: String?, val due: String?, val overdue: Boolean, val daysLeft: Int?)

/** O diário de saúde e o texto para levar à consulta. */
object HealthLog {
    private const val RECENT_DAYS = 30
    private val months = listOf("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")

    /** Do mais novo ao mais antigo. */
    fun list(data: ProtocolData): List<HealthEntry> = data.health.values.sortedByDescending { it.date }
    private fun list(data: ProtocolData, kind: HealthKind) = list(data).filter { it.kind == kind }
    fun lastPressure(data: ProtocolData): HealthEntry? = list(data, HealthKind.PRESSURE).firstOrNull()

    /** Cada exame com o último valor e o anterior. */
    fun markers(data: ProtocolData): List<ExamMarker> = list(data, HealthKind.EXAM).flatMap { e -> e.exam.map { e.date to it } }.groupBy { it.second.name.lowercase(Locale.ROOT) }.values.map { all ->
        fun value(i: Int) = all.getOrNull(i)?.let { (date, x) -> DatedValue(date, x.value) }
        ExamMarker(all[0].second.name, all[0].second.unit, value(0)!!, value(1))
    }

    /** Sem intervalo (0) ou sem exame registrado, sem data. */
    fun examSchedule(data: ProtocolData, everyWeeks: Int, today: String): ExamSchedule {
        val last = list(data, HealthKind.EXAM).firstOrNull()?.date
        val due = last?.takeIf { everyWeeks > 0 }?.let { Dates.addDays(it, everyWeeks * 7) } ?: return ExamSchedule(last, null, false, null)
        return ExamSchedule(last, due, due <= today, Dates.between(today, due))
    }

    /** Dos últimos 30 dias, do mais frequente ao menos. */
    fun symptoms(data: ProtocolData, today: String): List<Pair<String, Int>> = list(data, HealthKind.SYMPTOMS).filter { it.date > Dates.addDays(today, -RECENT_DAYS) }.flatMap { it.symptoms }.groupingBy { it }.eachCount().toList()
        .sortedWith(compareByDescending<Pair<String, Int>> { it.second }.thenBy { ExerciseName.key(it.first) }.thenBy { it.first })

    private fun day(date: String) = "${date.drop(8).toInt()} ${months[date.substring(5, 7).toInt() - 1]} ${date.take(4)}"
    private fun lower(text: String) = text.lowercase(Locale.ROOT)

    fun line(i: ProtocolItem): String {
        val dose = Protocols.text(i.dose, i.unit)
        val weekly = if (i.schedule == DoseSchedule.Every(7) && i.daily == 1) "" else ", ${Protocols.text(Protocols.weekly(i), i.unit)} por semana"
        val bottle = i.volume?.let { " (frasco com ${Protocols.text(i.perMl!!, i.unit)}/ml: ${Protocols.volumeText(it)} por dose)" }.orEmpty()
        val weeks = if (i.fromWeek == null && i.toWeek == null) "" else " (semanas ${i.fromWeek ?: 1}${i.toWeek?.let { " a $it" } ?: " em diante"})"
        return "${i.name}: $dose ${Protocols.scheduleText(i)}, ${lower(i.route.label)}$weekly$bottle$weeks"
    }

    /** Resumo em texto, para copiar e levar à consulta. */
    fun doctorSummary(data: ProtocolData, today: String): String {
        val lines = mutableListOf("Resumo do protocolo, ${day(today)}")
        fun section(title: String, list: List<String>) { if (list.isNotEmpty()) lines += listOf("", title) + list }
        fun describe(p: Protocol): List<String> {
            val s = Protocols.status(p, today)
            val from = day(p.startDate)
            val period = if (s.future) "começa em $from" else if (s.ended) "de $from a ${day(s.end!!)}" else "desde $from, semana ${s.week}${s.totalWeeks?.let { " de $it" }.orEmpty()}"
            val a = Protocols.adherence(data, p, today)
            return listOf("", "${p.name} (${lower(p.kind.label)}, $period)") + p.items.map { "- ${line(it)}" } +
                listOfNotNull("Doses registradas: ${a.taken} de ${a.due} previstas".takeIf { a.due > 0 }, p.note?.takeIf { it.isNotEmpty() }?.let { "Obs.: $it" })
        }
        val (current, past) = data.protocols.values.sortedByDescending { it.startDate }.partition { Protocols.isActive(it, today) || Protocols.isFuture(it, today) }
        section("EM USO", current.flatMap(::describe))
        section("ANTERIORES", past.take(3).flatMap(::describe))
        val since = Dates.addDays(today, 1 - RECENT_DAYS)
        // a dose de um protocolo apagado continua no diário, como avulsa
        section("DOSES AVULSAS (30 DIAS)", Protocols.doses(data).filter { it.protocolId !in data.protocols && it.date >= since }.map { "- ${day(it.date)}: ${it.name} ${Protocols.text(it.dose, it.unit)}, ${lower(it.route.label)}" })
        fun number(n: Double) = decimal(roundKg(n))
        section("EXAMES (ÚLTIMO RESULTADO)", markers(data).map { m -> "- ${m.name}: ${number(m.last.value)} ${m.unit} em ${day(m.last.date)}${m.previous?.let { " (antes ${number(it.value)} em ${day(it.date)})" }.orEmpty()}" })
        section("PRESSÃO", list(data, HealthKind.PRESSURE).take(5).map { e -> "- ${day(e.date)}: ${decimal(e.pressure!!.sys)}/${decimal(e.pressure.dia)} mmHg${e.pressure.pulse?.let { ", pulso ${decimal(it)}" }.orEmpty()}" })
        symptoms(data, today).takeIf { it.isNotEmpty() }?.let { all -> lines += listOf("", "SINTOMAS (30 DIAS): ${all.joinToString(", ") { (name, n) -> "${lower(name)} (${n}x)" }}") }
        section("ANOTAÇÕES (30 DIAS)", list(data).filter { !it.text.isNullOrEmpty() && it.kind != HealthKind.EXAM && it.date >= since }.map { "- ${day(it.date)}: ${it.text}" })
        lines += listOf("", "Registro feito pela própria pessoa no app Treino Personalizado.")
        return lines.joinToString("\n")
    }
}
